import {
  DEFAULT_CONTRAST_FACTOR,
  DEFAULT_MAX_OCR_IMAGE_HEIGHT,
  DEFAULT_MAX_OCR_IMAGE_WIDTH,
  DEFAULT_MAX_OCR_PIXEL_BUDGET,
  MAX_RECEIPT_FILE_SIZE_BYTES,
  SUPPORTED_RECEIPT_IMAGE_MIME_TYPES,
  type ImageValidationResult,
  type OcrImagePreprocessorOptions,
  type PreprocessedImageResult,
  type ScaledImageDimensions,
  type SupportedReceiptImageMimeType,
} from "./types";

const SUPPORTED_MIME_SET: ReadonlySet<string> = new Set(
  SUPPORTED_RECEIPT_IMAGE_MIME_TYPES,
);

const MAX_MB_LABEL = Math.round(MAX_RECEIPT_FILE_SIZE_BYTES / (1024 * 1024));

export function validateReceiptImageFile(
  file: Pick<File, "type" | "size">,
): ImageValidationResult {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: {
        code: "EMPTY_FILE",
        message: "The selected image file appears to be empty.",
      },
    };
  }

  if (file.size > MAX_RECEIPT_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: {
        code: "FILE_TOO_LARGE",
        message: `Receipt images must be ${MAX_MB_LABEL} MB or smaller.`,
      },
    };
  }

  const normalizedMime = file.type.trim().toLowerCase();
  if (!SUPPORTED_MIME_SET.has(normalizedMime)) {
    return {
      ok: false,
      error: {
        code: "UNSUPPORTED_MIME_TYPE",
        message:
          "Unsupported file format. Choose a PNG, JPG, JPEG, or WebP receipt image.",
      },
    };
  }

  return {
    ok: true,
    mimeType: normalizedMime as SupportedReceiptImageMimeType,
    fileSize: file.size,
  };
}

/**
 * Scales oversized images down cleanly while preserving aspect ratio and
 * staying within width, height, and pixel memory caps. Never upscales.
 */
export function calculateScaledDimensions(
  width: number,
  height: number,
  maxWidth: number = DEFAULT_MAX_OCR_IMAGE_WIDTH,
  maxHeight: number = DEFAULT_MAX_OCR_IMAGE_HEIGHT,
  maxPixelBudget: number = DEFAULT_MAX_OCR_PIXEL_BUDGET,
): ScaledImageDimensions {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error("Invalid image dimensions.");
  }

  const safeMaxW = Math.max(1, maxWidth);
  const safeMaxH = Math.max(1, maxHeight);
  const safeBudget = Math.max(1, maxPixelBudget);

  let scale = 1;
  if (width > safeMaxW) {
    scale = Math.min(scale, safeMaxW / width);
  }
  if (height > safeMaxH) {
    scale = Math.min(scale, safeMaxH / height);
  }

  const totalPixels = width * height;
  if (totalPixels * scale * scale > safeBudget) {
    scale = Math.min(scale, Math.sqrt(safeBudget / totalPixels));
  }

  if (scale >= 1) {
    return {
      width: Math.round(width),
      height: Math.round(height),
      wasResized: false,
    };
  }

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    wasResized: true,
  };
}

/**
 * Converts RGBA pixels in-place to BT.601 grayscale and boosts text contrast
 * gently to sharpen receipt ink against light paper or mobile screenshots.
 */
export function applyGrayscaleAndContrast(
  rgbaData: Uint8ClampedArray,
  contrastFactor: number = DEFAULT_CONTRAST_FACTOR,
): void {
  const safeFactor =
    Number.isFinite(contrastFactor) && contrastFactor > 0
      ? contrastFactor
      : 1;

  for (let i = 0; i < rgbaData.length; i += 4) {
    const luminance =
      0.299 * rgbaData[i] +
      0.587 * rgbaData[i + 1] +
      0.114 * rgbaData[i + 2];
    const adjusted = (luminance - 128) * safeFactor + 128;
    const clamped = adjusted < 0 ? 0 : adjusted > 255 ? 255 : Math.round(adjusted);
    rgbaData[i] = clamped;
    rgbaData[i + 1] = clamped;
    rgbaData[i + 2] = clamped;
  }
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return Promise.reject(new Error("Browser URL APIs are unavailable."));
  }

  const objectUrl = URL.createObjectURL(file);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";

    const finalize = () => {
      URL.revokeObjectURL(objectUrl);
    };

    img.onload = () => {
      finalize();
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new Error("Loaded image has zero dimensions."));
        return;
      }
      resolve(img);
    };

    img.onerror = () => {
      finalize();
      reject(new Error("Corrupted or unreadable image file."));
    };

    img.src = objectUrl;
  });
}

/**
 * Reads an uploaded receipt image exclusively in browser memory onto a scaled
 * temporary canvas without modifying the original File.
 */
export async function preprocessImageForOcr(
  file: File,
  options: OcrImagePreprocessorOptions = {},
): Promise<PreprocessedImageResult> {
  if (typeof document === "undefined") {
    throw new Error("DOM canvas preprocessing requires a browser environment.");
  }

  const image = await loadImageFromFile(file);
  const originalWidth = image.naturalWidth;
  const originalHeight = image.naturalHeight;

  const scaled = calculateScaledDimensions(
    originalWidth,
    originalHeight,
    options.maxWidth ?? DEFAULT_MAX_OCR_IMAGE_WIDTH,
    options.maxHeight ?? DEFAULT_MAX_OCR_IMAGE_HEIGHT,
    options.maxPixelBudget ?? DEFAULT_MAX_OCR_PIXEL_BUDGET,
  );

  const canvas = document.createElement("canvas");
  canvas.width = scaled.width;
  canvas.height = scaled.height;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    throw new Error("Canvas 2D context is unavailable.");
  }

  ctx.drawImage(image, 0, 0, scaled.width, scaled.height);

  const applyGray = options.grayscale !== false;
  if (applyGray) {
    const imageData = ctx.getImageData(0, 0, scaled.width, scaled.height);
    applyGrayscaleAndContrast(
      imageData.data,
      options.contrastFactor ?? DEFAULT_CONTRAST_FACTOR,
    );
    ctx.putImageData(imageData, 0, 0);
  }

  return {
    canvas,
    originalWidth,
    originalHeight,
    processedWidth: scaled.width,
    processedHeight: scaled.height,
    wasResized: scaled.wasResized,
    grayscaleApplied: applyGray,
    cleanup: () => {
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
