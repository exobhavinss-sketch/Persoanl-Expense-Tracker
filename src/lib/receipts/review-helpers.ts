import {
  getConfidenceMeta,
  type ConfidenceTier,
} from "@/components/receipts/scanner-helpers";
import type { ParsedReceipt } from "@/lib/receipts/types";
import type {
  CategoryOption,
  PaymentMethodOption,
} from "@/lib/transactions/types";
import type { ReceiptReviewValues } from "./review-schema";

export type ReviewTrackableField =
  | "merchantName"
  | "amount"
  | "transactionType"
  | "transactionDate"
  | "transactionTime"
  | "paymentMethodId"
  | "categoryId"
  | "spendingType"
  | "transactionReference"
  | "notes";

export type EditedFieldsMap = Record<ReviewTrackableField, boolean>;

export function createInitialEditedFieldsMap(): EditedFieldsMap {
  return {
    merchantName: false,
    amount: false,
    transactionType: false,
    transactionDate: false,
    transactionTime: false,
    paymentMethodId: false,
    categoryId: false,
    spendingType: false,
    transactionReference: false,
    notes: false,
  };
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

/**
 * Matches an OCR payment-method hint against the authenticated user's saved
 * payment methods ONLY when there is a single unambiguous match.
 */
export function matchPaymentMethodHint(
  hint: string | null,
  paymentMethods: readonly PaymentMethodOption[],
): string | null {
  if (!hint || paymentMethods.length === 0) {
    return null;
  }

  const trimmedHint = hint.trim().toLowerCase();
  const normalizedHint = normalizeToken(hint);

  // 1. Exact case-insensitive name match
  const exactMatches = paymentMethods.filter(
    (method) => method.name.trim().toLowerCase() === trimmedHint,
  );
  if (exactMatches.length === 1) {
    return exactMatches[0].id;
  }
  if (exactMatches.length > 1) {
    return null;
  }

  // 2. Normalized provider match (e.g. "Google Pay" -> "google_pay")
  const providerMatches = paymentMethods.filter(
    (method) => normalizeToken(method.name) === normalizedHint,
  );
  if (providerMatches.length === 1) {
    return providerMatches[0].id;
  }

  return null;
}

export function hasAmbiguousParsedDate(parsed: ParsedReceipt): boolean {
  if (parsed.transactionDate === null) {
    return parsed.candidates.dates.length > 0;
  }

  return (
    parsed.candidates.dates.length > 1 &&
    parsed.warnings.some((warning) => /multiple dates found/i.test(warning))
  );
}

export function hasAmbiguousParsedAmount(parsed: ParsedReceipt): boolean {
  return parsed.amountPaise === null && parsed.candidates.amounts.length >= 2;
}

/**
 * Maps deterministic ParsedReceipt output into initial editable review values.
 * Never invents missing values, substitutes today's date, selects ambiguous
 * amounts/dates, auto-assigns categories/Needs-Wants, or silently converts refunds.
 */
export function buildInitialReviewValues(
  parsed: ParsedReceipt,
  paymentMethods: readonly PaymentMethodOption[],
): ReceiptReviewValues {
  const ambiguousDate = hasAmbiguousParsedDate(parsed);
  const resolvedPaymentMethodId =
    matchPaymentMethodHint(parsed.paymentMethodHint, paymentMethods) ?? "";

  const initialType: "" | "expense" | "income" =
    parsed.transactionType === "expense" || parsed.transactionType === "income"
      ? parsed.transactionType
      : "";

  const initialAmount =
    parsed.amountPaise !== null
      ? (parsed.amountPaise / 100).toFixed(2)
      : "";

  const initialDate =
    parsed.transactionDate && !ambiguousDate ? parsed.transactionDate : "";

  return {
    merchantName: parsed.merchantName ?? "",
    amount: initialAmount,
    transactionType: initialType,
    transactionDate: initialDate,
    transactionTime: parsed.transactionTime ?? "",
    paymentMethodId: resolvedPaymentMethodId,
    categoryId: "",
    spendingType: "",
    transactionReference: parsed.transactionReference ?? "",
    notes: "",
    refundRepresentationConfirmed: false,
  };
}

export type FieldReviewBadge = Readonly<{
  variant: ConfidenceTier | "manually_edited";
  label: string;
  hint: string;
}>;

/**
 * Resolves the UI status indicator for a review field.
 * Once edited by the user, the field always shows "Manually corrected" instead
 * of presenting stale OCR confidence as certainty for user-entered data.
 */
export function getFieldReviewBadge(options: {
  field: ReviewTrackableField;
  parsed: ParsedReceipt;
  edited: boolean;
  preselectedValue: boolean;
}): FieldReviewBadge {
  if (options.edited) {
    return {
      variant: "manually_edited",
      label: "Manually corrected",
      hint: "Edited or confirmed by you",
    };
  }

  let score = 0;
  switch (options.field) {
    case "merchantName":
      score = options.preselectedValue ? options.parsed.confidence.merchant : 0;
      break;
    case "amount":
      score = options.preselectedValue ? options.parsed.confidence.amount : 0;
      break;
    case "transactionDate":
      score = options.preselectedValue ? options.parsed.confidence.date : 0;
      break;
    case "transactionTime":
      score = options.preselectedValue ? options.parsed.confidence.time : 0;
      break;
    case "paymentMethodId":
      score = options.preselectedValue
        ? options.parsed.confidence.paymentMethod
        : 0;
      break;
    case "transactionReference":
      score = options.preselectedValue ? options.parsed.confidence.reference : 0;
      break;
    case "transactionType":
      score = options.preselectedValue
        ? options.parsed.confidence.transactionType
        : 0;
      break;
    case "categoryId":
    case "spendingType":
    case "notes":
      score = 0;
      break;
  }

  const meta = getConfidenceMeta(score);
  return {
    variant: meta.tier,
    label: score > 0 ? meta.label : "Not detected",
    hint: meta.hint,
  };
}

export function resolveCategoryName(
  categoryId: string,
  categories: readonly CategoryOption[],
): string {
  return (
    categories.find((category) => category.id === categoryId)?.name ??
    "Unknown category"
  );
}

export function resolvePaymentMethodName(
  paymentMethodId: string,
  paymentMethods: readonly PaymentMethodOption[],
): string {
  return (
    paymentMethods.find((method) => method.id === paymentMethodId)?.name ??
    "Unknown payment method"
  );
}
