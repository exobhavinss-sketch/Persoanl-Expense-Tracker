import type { OcrStage } from "@/lib/receipts/ocr/types";
import type { ParsedReceipt, ParsedTransactionType } from "@/lib/receipts/types";

export type ConfidenceTier = "high" | "medium" | "low" | "missing";

export type ConfidenceDisplayMeta = Readonly<{
  tier: ConfidenceTier;
  label: string;
  hint: string;
}>;

export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function getConfidenceMeta(score: number): ConfidenceDisplayMeta {
  if (!Number.isFinite(score) || score <= 0) {
    return {
      tier: "missing",
      label: "Missing",
      hint: "Not detected",
    };
  }
  if (score >= 0.85) {
    return {
      tier: "high",
      label: "High confidence",
      hint: "Clearly detected",
    };
  }
  if (score >= 0.65) {
    return {
      tier: "medium",
      label: "Medium confidence",
      hint: "Review recommended",
    };
  }
  return {
    tier: "low",
    label: "Low confidence",
    hint: "Manual verification recommended",
  };
}

export function formatTransactionTypeLabel(type: ParsedTransactionType): string {
  switch (type) {
    case "expense":
      return "Expense";
    case "income":
      return "Income";
    case "refund":
      return "Refund";
    default:
      return "Not detected";
  }
}

export function getStageDisplayLabel(
  stage: OcrStage | "extracting" | "idle",
): string {
  switch (stage) {
    case "validating":
      return "Validating image";
    case "preprocessing":
      return "Preparing image";
    case "initializing_worker":
      return "Loading OCR engine";
    case "loading_language":
      return "Loading English model";
    case "recognizing":
      return "Recognizing text";
    case "extracting":
      return "Extracting transaction details";
    case "completed":
      return "Processing complete";
    case "cancelled":
      return "Cancelled";
    case "idle":
    default:
      return "Ready to scan";
  }
}

/**
 * Combines parser warnings with explicit notices for missing fields so the user
 * always sees what was ambiguous or absent without inventing values.
 */
export function buildScannerNotices(parsed: ParsedReceipt): string[] {
  const notices = [...parsed.warnings];

  const hasAmountWarning = notices.some((w) => /amount/i.test(w));
  if (parsed.amountPaise === null && !hasAmountWarning) {
    notices.push("Amount could not be identified.");
  }

  const hasDateWarning = notices.some((w) => /date/i.test(w));
  if (!parsed.transactionDate && !hasDateWarning) {
    notices.push("Transaction date could not be detected.");
  }

  const hasMerchantWarning = notices.some((w) => /merchant|payee/i.test(w));
  if (!parsed.merchantName && !hasMerchantWarning) {
    notices.push("Merchant could not be identified.");
  }

  if (!parsed.paymentMethodHint) {
    notices.push("Payment method could not be determined.");
  }

  const hasRefWarning = notices.some((w) => /reference/i.test(w));
  if (!parsed.transactionReference && !hasRefWarning) {
    notices.push("Transaction reference not found.");
  }

  return Array.from(new Set(notices));
}
