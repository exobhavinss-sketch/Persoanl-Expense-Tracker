import type {
  LocalTesseractLoggerMessage,
  LocalTesseractWorkerOptions,
  OcrError,
  OcrProgress,
} from "./types";

export const LOCAL_TESSERACT_BASE_PATH = "/tesseract";
export const LOCAL_TESSERACT_WORKER_PATH = "/tesseract/worker.min.js";
export const LOCAL_TESSERACT_CORE_PATH = "/tesseract/core";
export const LOCAL_TESSERACT_LANG_PATH = "/tesseract/lang";
export const LOCAL_TESSERACT_LANG_FILE = "/tesseract/lang/eng.traineddata.gz";

export const LOCAL_TESSERACT_CORE_FILES = [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-relaxedsimd-lstm.wasm.js",
] as const;

export const TESSERACT_LANGUAGE = "eng";
export const TESSERACT_OEM_LSTM_ONLY = 1;

function resolveLocalAssetUrl(relativePath: string, origin?: string): string {
  const cleanOrigin = origin?.trim().replace(/\/+$/, "");

  if (!cleanOrigin) {
    return relativePath;
  }

  let base: URL;
  try {
    base = new URL(cleanOrigin);
  } catch {
    throw new Error("Invalid application origin for local OCR assets.");
  }

  const resolved = new URL(relativePath, base);
  if (resolved.origin !== base.origin) {
    throw new Error("OCR asset URL must stay on the local application origin.");
  }

  return resolved.href;
}

/**
 * Builds strict self-hosted Tesseract.js worker options with zero external CDN
 * URLs, disabling worker blob wrappers and remote cache lookups.
 */
export function buildLocalTesseractWorkerOptions(
  origin?: string,
  logger?: (message: LocalTesseractLoggerMessage) => void,
): LocalTesseractWorkerOptions {
  const resolvedOrigin =
    origin ??
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : undefined);

  return {
    workerPath: resolveLocalAssetUrl(
      LOCAL_TESSERACT_WORKER_PATH,
      resolvedOrigin,
    ),
    corePath: resolveLocalAssetUrl(LOCAL_TESSERACT_CORE_PATH, resolvedOrigin),
    langPath: resolveLocalAssetUrl(LOCAL_TESSERACT_LANG_PATH, resolvedOrigin),
    workerBlobURL: false,
    gzip: true,
    legacyCore: false,
    legacyLang: false,
    cacheMethod: "none",
    ...(logger ? { logger } : {}),
  };
}

export function mapTesseractStatusToProgress(
  message: LocalTesseractLoggerMessage,
): OcrProgress {
  const rawProgress = Number.isFinite(message.progress)
    ? Math.min(1, Math.max(0, message.progress))
    : 0;
  const normalizedStatus = message.status.toLowerCase();

  if (
    normalizedStatus.includes("core") ||
    normalizedStatus.includes("initializing tesseract") ||
    normalizedStatus.includes("loading worker")
  ) {
    return {
      stage: "initializing_worker",
      progress: rawProgress,
      message: "Initializing local OCR engine…",
    };
  }

  if (
    normalizedStatus.includes("language") ||
    normalizedStatus.includes("traineddata") ||
    normalizedStatus.includes("initializing api")
  ) {
    return {
      stage: "loading_language",
      progress: rawProgress,
      message: "Loading English language model…",
    };
  }

  return {
    stage: "recognizing",
    progress: rawProgress,
    message: "Reading receipt text locally…",
  };
}

/**
 * Normalizes internal worker/WASM/network errors into safe user-facing messages
 * without exposing raw filesystem paths or secrets.
 */
export function classifyOcrRuntimeError(
  error: unknown,
  phase: "init" | "recognize",
): OcrError {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const lower = raw.toLowerCase();

  if (lower.includes("traineddata") || lower.includes("/tesseract/lang")) {
    return {
      code: "MISSING_LANGUAGE_DATA",
      message:
        "Local English OCR language data could not be loaded. Refresh the page and try again.",
    };
  }

  if (
    lower.includes("wasm") ||
    lower.includes("tesseractcore") ||
    lower.includes("/tesseract/core") ||
    lower.includes("webassembly")
  ) {
    return {
      code: "WASM_LOAD_FAILED",
      message:
        "The local OCR WebAssembly core failed to load in this browser.",
    };
  }

  if (
    phase === "init" ||
    lower.includes("worker") ||
    lower.includes("importscripts")
  ) {
    return {
      code: "WORKER_INIT_FAILED",
      message:
        "Could not start the local browser OCR worker. Try reloading the page.",
    };
  }

  return {
    code: "RECOGNITION_FAILED",
    message:
      "We could not read text from this image. Try a clearer photo or enter details manually.",
  };
}
