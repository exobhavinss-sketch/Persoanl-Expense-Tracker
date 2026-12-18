import {
  preprocessImageForOcr,
  validateReceiptImageFile,
} from "./image-preprocessor";
import type {
  MinimalOcrWorker,
  OcrProcessingOptions,
  OcrProgress,
  OcrWorkerFactory,
  PreprocessedImageResult,
  ReceiptOcrResult,
} from "./types";
import {
  buildLocalTesseractWorkerOptions,
  classifyOcrRuntimeError,
  mapTesseractStatusToProgress,
  TESSERACT_LANGUAGE,
  TESSERACT_OEM_LSTM_ONLY,
} from "./worker-config";

export * from "./types";
export * from "./worker-config";
export {
  applyGrayscaleAndContrast,
  calculateScaledDimensions,
  preprocessImageForOcr,
  validateReceiptImageFile,
} from "./image-preprocessor";

function reportProgress(
  options: OcrProcessingOptions,
  progress: OcrProgress,
): void {
  options.onProgress?.(progress);
}

function cancelledResult(): ReceiptOcrResult {
  return {
    ok: false,
    error: {
      code: "CANCELLED",
      message: "Receipt text recognition was cancelled.",
    },
  };
}

function countTextMetrics(text: string): { lineCount: number; wordCount: number } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { lineCount: 0, wordCount: 0 };
  }
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const words = trimmed.split(/\s+/).filter(Boolean);
  return { lineCount: lines.length, wordCount: words.length };
}

async function createDefaultTesseractWorker(
  ...args: Parameters<OcrWorkerFactory>
): Promise<MinimalOcrWorker> {
  const [lang, oem, workerOptions] = args;
  const imported = await import("tesseract.js");
  const mod =
    typeof imported.createWorker === "function"
      ? imported
      : (imported as unknown as { default: typeof imported }).default;

  const worker = await mod.createWorker(
    lang,
    oem,
    workerOptions as unknown as Parameters<typeof mod.createWorker>[2],
  );
  return worker as unknown as MinimalOcrWorker;
}

/**
 * Runs local browser-only OCR on a receipt image File inside a Web Worker using
 * self-hosted Tesseract.js worker, WASM core, and English language assets.
 * Automatically terminates worker and canvas resources after completion or abort.
 */
export async function runReceiptOcr(
  file: File,
  options: OcrProcessingOptions = {},
): Promise<ReceiptOcrResult> {
  if (typeof window === "undefined") {
    return {
      ok: false,
      error: {
        code: "BROWSER_UNSUPPORTED",
        message: "Receipt OCR can only run locally in a web browser.",
      },
    };
  }

  if (options.signal?.aborted) {
    reportProgress(options, {
      stage: "cancelled",
      progress: 0,
      message: "Cancelled.",
    });
    return cancelledResult();
  }

  const startedAt =
    typeof performance !== "undefined" ? performance.now() : Date.now();

  reportProgress(options, {
    stage: "validating",
    progress: 0.1,
    message: "Validating receipt image…",
  });

  const validation = validateReceiptImageFile(file);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  let preprocessed: PreprocessedImageResult | null = null;
  let worker: MinimalOcrWorker | null = null;
  let aborted = false;

  const terminateWorkerSafely = async () => {
    if (!worker) {
      return;
    }
    const current = worker;
    worker = null;
    try {
      await current.terminate();
    } catch {
      // Ignore cleanup errors during worker shutdown.
    }
  };

  const handleAbort = () => {
    aborted = true;
    reportProgress(options, {
      stage: "cancelled",
      progress: 0,
      message: "Cancelling OCR…",
    });
    void terminateWorkerSafely();
  };

  options.signal?.addEventListener("abort", handleAbort, { once: true });

  try {
    reportProgress(options, {
      stage: "preprocessing",
      progress: 0.25,
      message: "Preparing image for OCR…",
    });

    try {
      preprocessed = await preprocessImageForOcr(file, {
        maxWidth: options.maxWidth,
        maxHeight: options.maxHeight,
        grayscale: options.grayscale,
        contrastFactor: options.contrastFactor,
      });
    } catch {
      return {
        ok: false,
        error: {
          code: "CORRUPTED_IMAGE",
          message:
            "This image could not be decoded. Please choose a valid PNG, JPG, or WebP file.",
        },
      };
    }

    if (aborted || options.signal?.aborted) {
      return cancelledResult();
    }

    reportProgress(options, {
      stage: "initializing_worker",
      progress: 0,
      message: "Initializing local OCR engine…",
    });

    const workerOrigin = options.resolveOrigin
      ? options.resolveOrigin()
      : window.location?.origin;

    const workerOptions = buildLocalTesseractWorkerOptions(
      workerOrigin,
      (message) => {
        if (!aborted && !options.signal?.aborted) {
          reportProgress(options, mapTesseractStatusToProgress(message));
        }
      },
    );

    const makeWorker = options.workerFactory ?? createDefaultTesseractWorker;

    try {
      worker = await makeWorker(
        TESSERACT_LANGUAGE,
        TESSERACT_OEM_LSTM_ONLY,
        workerOptions,
      );
    } catch (error) {
      if (aborted || options.signal?.aborted) {
        return cancelledResult();
      }
      return { ok: false, error: classifyOcrRuntimeError(error, "init") };
    }

    if (aborted || options.signal?.aborted) {
      return cancelledResult();
    }

    reportProgress(options, {
      stage: "recognizing",
      progress: 0.1,
      message: "Reading receipt text locally…",
    });

    let recognition: Awaited<ReturnType<MinimalOcrWorker["recognize"]>>;
    try {
      recognition = await worker.recognize(preprocessed.canvas);
    } catch (error) {
      if (aborted || options.signal?.aborted) {
        return cancelledResult();
      }
      return { ok: false, error: classifyOcrRuntimeError(error, "recognize") };
    }

    if (aborted || options.signal?.aborted) {
      return cancelledResult();
    }

    const finishedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const rawText = recognition.data.text ?? "";
    const confidence = Number.isFinite(recognition.data.confidence)
      ? Math.min(100, Math.max(0, Number(recognition.data.confidence.toFixed(1))))
      : 0;
    const { lineCount, wordCount } = countTextMetrics(rawText);

    reportProgress(options, {
      stage: "completed",
      progress: 1,
      message: "OCR completed.",
    });

    return {
      ok: true,
      text: rawText,
      confidence,
      lineCount,
      wordCount,
      durationMs: Math.max(1, Math.round(finishedAt - startedAt)),
      imageMeta: {
        mimeType: validation.mimeType,
        fileSize: validation.fileSize,
        originalWidth: preprocessed.originalWidth,
        originalHeight: preprocessed.originalHeight,
        processedWidth: preprocessed.processedWidth,
        processedHeight: preprocessed.processedHeight,
        wasResized: preprocessed.wasResized,
        grayscaleApplied: preprocessed.grayscaleApplied,
      },
    };
  } finally {
    options.signal?.removeEventListener("abort", handleAbort);
    await terminateWorkerSafely();
    preprocessed?.cleanup();
  }
}
