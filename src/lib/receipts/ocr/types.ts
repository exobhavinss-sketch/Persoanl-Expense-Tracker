export const SUPPORTED_RECEIPT_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
] as const;

export type SupportedReceiptImageMimeType =
  (typeof SUPPORTED_RECEIPT_IMAGE_MIME_TYPES)[number];

/** Maximum file size aligned with DB/Storage constraints (10 MB). */
export const MAX_RECEIPT_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export const DEFAULT_MAX_OCR_IMAGE_WIDTH = 1800;
export const DEFAULT_MAX_OCR_IMAGE_HEIGHT = 3200;
export const DEFAULT_MAX_OCR_PIXEL_BUDGET = 6_000_000;
export const DEFAULT_CONTRAST_FACTOR = 1.18;

export type OcrStage =
  | "validating"
  | "preprocessing"
  | "initializing_worker"
  | "loading_language"
  | "recognizing"
  | "completed"
  | "cancelled";

export type OcrProgress = Readonly<{
  stage: OcrStage;
  /** Progress normalized to 0..1 within the active stage or overall flow. */
  progress: number;
  message: string;
}>;

export type OcrErrorCode =
  | "UNSUPPORTED_MIME_TYPE"
  | "FILE_TOO_LARGE"
  | "EMPTY_FILE"
  | "CORRUPTED_IMAGE"
  | "BROWSER_UNSUPPORTED"
  | "WORKER_INIT_FAILED"
  | "MISSING_LANGUAGE_DATA"
  | "WASM_LOAD_FAILED"
  | "RECOGNITION_FAILED"
  | "CANCELLED";

export type OcrError = Readonly<{
  code: OcrErrorCode;
  message: string;
}>;

export type ImageValidationResult =
  | Readonly<{
      ok: true;
      mimeType: SupportedReceiptImageMimeType;
      fileSize: number;
    }>
  | Readonly<{
      ok: false;
      error: OcrError;
    }>;

export type ScaledImageDimensions = Readonly<{
  width: number;
  height: number;
  wasResized: boolean;
}>;

export type PreprocessedImageResult = Readonly<{
  canvas: HTMLCanvasElement;
  originalWidth: number;
  originalHeight: number;
  processedWidth: number;
  processedHeight: number;
  wasResized: boolean;
  grayscaleApplied: boolean;
  cleanup: () => void;
}>;

export type OcrImagePreprocessorOptions = Readonly<{
  maxWidth?: number;
  maxHeight?: number;
  maxPixelBudget?: number;
  grayscale?: boolean;
  contrastFactor?: number;
}>;

export type LocalTesseractLoggerMessage = Readonly<{
  status: string;
  progress: number;
}>;

export type LocalTesseractWorkerOptions = Readonly<{
  workerPath: string;
  corePath: string;
  langPath: string;
  workerBlobURL: false;
  gzip: true;
  legacyCore: false;
  legacyLang: false;
  cacheMethod: "none";
  logger?: (message: LocalTesseractLoggerMessage) => void;
}>;

export type MinimalOcrWorker = Readonly<{
  recognize: (
    image: HTMLCanvasElement | Blob | File | string,
  ) => Promise<
    Readonly<{
      data: Readonly<{
        text: string;
        confidence: number;
      }>;
    }>
  >;
  terminate: () => Promise<unknown>;
}>;

export type OcrWorkerFactory = (
  lang: string,
  oem: number,
  options: LocalTesseractWorkerOptions,
) => Promise<MinimalOcrWorker>;

export type OcrProcessingOptions = Readonly<{
  maxWidth?: number;
  maxHeight?: number;
  grayscale?: boolean;
  contrastFactor?: number;
  signal?: AbortSignal;
  onProgress?: (progress: OcrProgress) => void;
  resolveOrigin?: () => string;
  workerFactory?: OcrWorkerFactory;
}>;

export type ReceiptOcrImageMeta = Readonly<{
  mimeType: SupportedReceiptImageMimeType;
  fileSize: number;
  originalWidth: number;
  originalHeight: number;
  processedWidth: number;
  processedHeight: number;
  wasResized: boolean;
  grayscaleApplied: boolean;
}>;

export type ReceiptOcrResult =
  | Readonly<{
      ok: true;
      text: string;
      confidence: number;
      lineCount: number;
      wordCount: number;
      durationMs: number;
      imageMeta: ReceiptOcrImageMeta;
    }>
  | Readonly<{
      ok: false;
      error: OcrError;
    }>;
