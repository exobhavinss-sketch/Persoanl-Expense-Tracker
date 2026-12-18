import { z } from "zod";
import type {
  CategoryOption,
  PaymentMethodOption,
} from "@/lib/transactions/types";
import { MAX_RECEIPT_FILE_SIZE_BYTES } from "./ocr/types";
import { createReceiptReviewSchema, receiptReviewSchema } from "./review-schema";
import { sanitizeSensitiveText } from "./sanitizer";
import type { SanitizedReceiptSummary } from "./types";

export const RECEIPTS_BUCKET_NAME = "receipts";
export const RECEIPT_SIGNED_PREVIEW_TTL_SECONDS = 60;

export const ALLOWED_RECEIPT_PERSISTENCE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const MIME_TO_EXTENSION: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Sanitizes a user-provided filename to a safe basename without path segments,
 * traversal tokens, or unsafe characters, falling back to `receipt.<ext>`.
 */
export function sanitizeReceiptFilename(
  rawName: string,
  mimeType: string,
): string {
  const fallbackExt = MIME_TO_EXTENSION[mimeType] ?? "bin";
  const baseName = rawName.split(/[\\/]/).pop() ?? "";
  const withoutExtension = baseName.replace(/\.[a-z0-9]{1,8}$/i, "");
  const cleaned = withoutExtension
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/\.{2,}/g, ".")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 100);

  if (!cleaned || cleaned.length === 0) {
    return `receipt.${fallbackExt}`;
  }

  // Always derive the stored extension from the validated MIME type so a
  // mismatched client filename cannot mislabel the stored object.
  return `${cleaned}.${fallbackExt}`;
}

export function isValidReceiptIdentifier(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

/**
 * Builds an owner-scoped storage object path matching RLS and migration 007 constraints:
 * `{userId}/{receiptId}/{sanitizedFilename}`.
 */
export function buildReceiptStoragePath(options: {
  userId: string;
  receiptId: string;
  originalFilename: string;
  mimeType: string;
}): string {
  if (!UUID_REGEX.test(options.userId) || !UUID_REGEX.test(options.receiptId)) {
    throw new Error("Invalid identifier for receipt storage path.");
  }

  const safeFilename = sanitizeReceiptFilename(
    options.originalFilename,
    options.mimeType,
  );
  const path = `${options.userId}/${options.receiptId}/${safeFilename}`;
  if (path.length > 512) {
    return `${options.userId}/${options.receiptId}/receipt.${MIME_TO_EXTENSION[options.mimeType] ?? "bin"}`;
  }
  return path;
}

/**
 * Strictly validates that a storage path belongs to the authenticated user
 * and scoped receipt UUID with zero traversal risk.
 */
export function isValidOwnerStoragePath(options: {
  storagePath: string;
  userId: string;
  receiptId: string;
}): boolean {
  const { storagePath, userId, receiptId } = options;
  if (
    typeof storagePath !== "string" ||
    storagePath.length === 0 ||
    storagePath.length > 512 ||
    storagePath.startsWith("/") ||
    storagePath.includes("..") ||
    storagePath.includes("\\")
  ) {
    return false;
  }

  const segments = storagePath.split("/");
  if (segments.length !== 3) {
    return false;
  }

  return (
    segments[0] === userId &&
    segments[1] === receiptId &&
    /^[a-zA-Z0-9._-]+$/.test(segments[2]) &&
    segments[2].length <= 140
  );
}

export const receiptFileMetadataSchema = z.object({
  originalFilename: z
    .string({ error: "Receipt filename is required." })
    .trim()
    .min(1, "Receipt filename is required.")
    .max(255, "Receipt filename must be 255 characters or fewer."),
  mimeType: z.enum(ALLOWED_RECEIPT_PERSISTENCE_MIME_TYPES, {
    error: "Unsupported receipt image format. Upload JPEG, PNG, or WebP.",
  }),
  fileSize: z
    .number({ error: "Receipt file size is invalid." })
    .int("Receipt file size must be a whole number of bytes.")
    .positive("Receipt file cannot be empty.")
    .max(
      MAX_RECEIPT_FILE_SIZE_BYTES,
      "Receipt file exceeds the 10 MB maximum limit.",
    ),
});

export const sanitizedReceiptSummarySchema = z.object({
  merchantName: z.string().trim().max(120).nullable(),
  amount: z.number().finite().positive().nullable(),
  amountPaise: z.number().int().positive().nullable(),
  currency: z.literal("INR"),
  transactionDate: z.string().nullable(),
  transactionTime: z.string().nullable(),
  paymentMethodHint: z.string().trim().max(80).nullable(),
  transactionReference: z.string().trim().max(128).nullable(),
  transactionType: z.enum(["expense", "income", "refund", "unknown"]),
  confidence: z.object({
    merchant: z.number().min(0).max(1),
    amount: z.number().min(0).max(1),
    date: z.number().min(0).max(1),
    time: z.number().min(0).max(1),
    paymentMethod: z.number().min(0).max(1),
    reference: z.number().min(0).max(1),
    transactionType: z.number().min(0).max(1),
  }),
  warnings: z.array(z.string().max(300)).max(20),
});

/**
 * Normalizes and sanitizes any browser-supplied summary JSON so no raw OCR text,
 * card/account numbers, OTPs, or secrets are ever persisted into `extracted_data`.
 */
export function coerceSanitizedSummary(
  summary: SanitizedReceiptSummary | null | undefined,
): SanitizedReceiptSummary | null {
  if (!summary) {
    return null;
  }

  const parsed = sanitizedReceiptSummarySchema.safeParse(summary);
  if (!parsed.success) {
    return null;
  }

  const data = parsed.data;
  return {
    ...data,
    merchantName: data.merchantName
      ? sanitizeSensitiveText(data.merchantName).slice(0, 120) || null
      : null,
    transactionReference: data.transactionReference
      ? sanitizeSensitiveText(data.transactionReference).slice(0, 128) || null
      : null,
    warnings: data.warnings.map((w) => sanitizeSensitiveText(w)),
  };
}

export const prepareReceiptUploadSchema = z.object({
  review: receiptReviewSchema,
  file: receiptFileMetadataSchema,
  duplicateAcknowledged: z.boolean(),
  refundDetected: z.boolean(),
});

export function createCompleteReceiptSchema(options: {
  categories: readonly CategoryOption[];
  paymentMethods: readonly PaymentMethodOption[];
  refundDetected: boolean;
}) {
  return z.object({
    receiptId: z.uuid("Invalid receipt reference."),
    storagePath: z.string().min(1).max(512),
    review: createReceiptReviewSchema(options),
    file: receiptFileMetadataSchema,
    duplicateAcknowledged: z.boolean(),
    refundDetected: z.boolean(),
    extractedSummary: sanitizedReceiptSummarySchema.nullable().optional(),
  });
}

export type ReceiptFileMetadataInput = z.infer<typeof receiptFileMetadataSchema>;
