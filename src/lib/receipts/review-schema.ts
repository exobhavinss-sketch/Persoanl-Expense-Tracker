import { z } from "zod";
import { isValidIsoDate } from "@/lib/transactions/format";
import type {
  CategoryOption,
  PaymentMethodOption,
} from "@/lib/transactions/types";
import {
  MAX_RECEIPT_AMOUNT_PAISE,
  MAX_RECEIPT_MERCHANT_LENGTH,
  MAX_RECEIPT_REFERENCE_LENGTH,
} from "./validation";

export const MAX_RECEIPT_NOTES_LENGTH = 500;

const AMOUNT_INPUT_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/;

/**
 * Parses a decimal INR string into exact integer paise without floating-point drift.
 * Returns null if the string fails numeric format, sign, precision, or schema limits.
 */
export function parseReviewAmountToPaise(raw: string): number | null {
  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (!AMOUNT_INPUT_PATTERN.test(trimmed)) {
    return null;
  }

  const [wholeRaw = "0", fractionRaw = ""] = trimmed.split(".");
  const wholeNum = Number.parseInt(wholeRaw, 10);
  const fractionNum = Number.parseInt(fractionRaw.padEnd(2, "0") || "0", 10);

  if (!Number.isFinite(wholeNum) || !Number.isFinite(fractionNum)) {
    return null;
  }

  const paise = wholeNum * 100 + fractionNum;
  if (paise <= 0 || paise > MAX_RECEIPT_AMOUNT_PAISE) {
    return null;
  }

  return paise;
}

/**
 * Validates and normalizes 24-hour time strings (H:mm, HH:mm, or HH:mm:ss) into HH:mm.
 * Empty string returns "" (optional field); invalid time strings return null.
 */
export function normalizeTimeToHHmm(raw: string): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return "";
  }

  const match = /^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const hour = Number.parseInt(match[1], 10);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) {
    return null;
  }

  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

export const receiptReviewSchema = z
  .object({
    merchantName: z
      .string({ error: "Enter a merchant name." })
      .trim()
      .min(1, "Enter a merchant name.")
      .max(
        MAX_RECEIPT_MERCHANT_LENGTH,
        `Merchant name must be ${MAX_RECEIPT_MERCHANT_LENGTH} characters or fewer.`,
      ),
    amount: z
      .string({ error: "Enter an amount." })
      .trim()
      .min(1, "Enter an amount.")
      .superRefine((value, ctx) => {
        if (value.startsWith("-")) {
          ctx.addIssue({
            code: "custom",
            message: "Amount must be greater than zero.",
          });
          return;
        }

        if (/^\d+\.\d{3,}$/.test(value)) {
          ctx.addIssue({
            code: "custom",
            message: "Enter a valid amount with up to 2 decimal places.",
          });
          return;
        }

        if (!AMOUNT_INPUT_PATTERN.test(value)) {
          ctx.addIssue({
            code: "custom",
            message: "Enter a valid positive INR amount (e.g. 250.00).",
          });
          return;
        }

        const [wholeRaw = "0", fractionRaw = ""] = value.split(".");
        const wholeNum = Number.parseInt(wholeRaw, 10);
        const fractionNum = Number.parseInt(fractionRaw.padEnd(2, "0") || "0", 10);
        const paise = wholeNum * 100 + fractionNum;

        if (paise <= 0) {
          ctx.addIssue({
            code: "custom",
            message: "Amount must be greater than zero.",
          });
          return;
        }

        if (paise > MAX_RECEIPT_AMOUNT_PAISE) {
          ctx.addIssue({
            code: "custom",
            message: "Amount must be 9,999,999,999.99 or less.",
          });
        }
      }),
    transactionType: z.enum(["", "expense", "income"], {
      error: "Select Expense or Income.",
    }),
    transactionDate: z
      .string({ error: "Select a transaction date." })
      .trim()
      .min(1, "Select a transaction date.")
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date.")
      .refine(isValidIsoDate, "Select a valid calendar date.")
      .refine(
        (value) => value >= "2000-01-01" && value <= "2100-12-31",
        "Choose a date between 2000 and 2100.",
      ),
    transactionTime: z
      .string()
      .trim()
      .refine(
        (value) => normalizeTimeToHHmm(value) !== null,
        "Enter a valid 24-hour time (HH:mm).",
      ),
    paymentMethodId: z.uuid("Select a payment method."),
    categoryId: z.uuid("Select a category."),
    spendingType: z.enum(["", "need", "want"], {
      error: "Choose Needs or Wants for an expense.",
    }),
    transactionReference: z
      .string()
      .trim()
      .max(
        MAX_RECEIPT_REFERENCE_LENGTH,
        `Transaction reference must be ${MAX_RECEIPT_REFERENCE_LENGTH} characters or fewer.`,
      ),
    notes: z
      .string()
      .trim()
      .max(
        MAX_RECEIPT_NOTES_LENGTH,
        `Notes / description must be ${MAX_RECEIPT_NOTES_LENGTH} characters or fewer.`,
      ),
    refundRepresentationConfirmed: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (
      values.transactionType !== "expense" &&
      values.transactionType !== "income"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["transactionType"],
        message: "Select Expense or Income.",
      });
    }

    if (
      values.transactionType === "expense" &&
      values.spendingType !== "need" &&
      values.spendingType !== "want"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["spendingType"],
        message: "Choose Needs or Wants for an expense.",
      });
    }

    if (values.transactionType === "income" && values.spendingType !== "") {
      ctx.addIssue({
        code: "custom",
        path: ["spendingType"],
        message:
          "Income transactions cannot carry a Needs or Wants classification.",
      });
    }
  });

export type ReceiptReviewValues = z.infer<typeof receiptReviewSchema>;
export type ReceiptReviewField = keyof ReceiptReviewValues;

export type ValidatedReceiptReview = Readonly<{
  merchantName: string;
  amount: string;
  amountPaise: number;
  transactionType: "expense" | "income";
  transactionDate: string;
  transactionTime: string;
  paymentMethodId: string;
  categoryId: string;
  spendingType: "need" | "want" | "";
  transactionReference: string;
  notes: string;
  refundRepresentationConfirmed: boolean;
}>;

/**
 * Builds the runtime schema scoped to the signed-in user's server-loaded
 * categories and payment methods, plus explicit refund handling confirmation.
 */
export function createReceiptReviewSchema(options: {
  categories: readonly CategoryOption[];
  paymentMethods: readonly PaymentMethodOption[];
  refundDetected: boolean;
}) {
  return receiptReviewSchema.superRefine((values, ctx) => {
    const validPayment = options.paymentMethods.some(
      (method) => method.id === values.paymentMethodId,
    );
    if (!validPayment) {
      ctx.addIssue({
        code: "custom",
        path: ["paymentMethodId"],
        message: "Select one of your available payment methods.",
      });
    }

    const matchedCategory = options.categories.find(
      (category) => category.id === values.categoryId,
    );
    if (!matchedCategory) {
      ctx.addIssue({
        code: "custom",
        path: ["categoryId"],
        message: "Select one of your available categories.",
      });
    } else if (
      (values.transactionType === "expense" ||
        values.transactionType === "income") &&
      matchedCategory.transactionType !== values.transactionType
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["categoryId"],
        message: "Select a category that matches this transaction type.",
      });
    }

    if (options.refundDetected && !values.refundRepresentationConfirmed) {
      ctx.addIssue({
        code: "custom",
        path: ["refundRepresentationConfirmed"],
        message:
          "Confirm how you want this refund represented before continuing.",
      });
    }
  });
}

/**
 * Normalizes validated review values (trims strings, normalizes HH:mm time,
 * computes exact integer paise, and strips Needs/Wants on income).
 */
export function finalizeReceiptReviewValues(
  values: ReceiptReviewValues,
): ValidatedReceiptReview | null {
  if (values.transactionType !== "expense" && values.transactionType !== "income") {
    return null;
  }

  const normalizedAmount = values.amount.trim();
  const paise = parseReviewAmountToPaise(normalizedAmount);
  if (paise === null) {
    return null;
  }

  const normalizedTime = normalizeTimeToHHmm(values.transactionTime);
  if (normalizedTime === null) {
    return null;
  }

  const whole = Math.floor(paise / 100);
  const frac = String(paise % 100).padStart(2, "0");

  return {
    merchantName: values.merchantName.trim(),
    amount: `${whole}.${frac}`,
    amountPaise: paise,
    transactionType: values.transactionType,
    transactionDate: values.transactionDate.trim(),
    transactionTime: normalizedTime,
    paymentMethodId: values.paymentMethodId,
    categoryId: values.categoryId,
    spendingType:
      values.transactionType === "expense" ? values.spendingType : "",
    transactionReference: values.transactionReference.trim(),
    notes: values.notes.trim(),
    refundRepresentationConfirmed: values.refundRepresentationConfirmed,
  };
}
