"use server";

import { z } from "zod";
import {
  buildDuplicateErrorResult,
  detectReceiptDuplicates,
  type DuplicateDetectionInput,
  type DuplicateDetectionResult,
} from "@/lib/receipts/duplicate-detection";
import {
  MAX_RECEIPT_AMOUNT_PAISE,
  MAX_RECEIPT_MERCHANT_LENGTH,
  MAX_RECEIPT_REFERENCE_LENGTH,
} from "@/lib/receipts/validation";
import { isValidIsoDate } from "@/lib/transactions/format";

const duplicateCheckInputSchema = z.object({
  merchantName: z
    .string()
    .trim()
    .max(MAX_RECEIPT_MERCHANT_LENGTH)
    .nullable(),
  amountPaise: z
    .number()
    .int()
    .positive()
    .max(MAX_RECEIPT_AMOUNT_PAISE)
    .nullable(),
  transactionDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidIsoDate)
    .nullable(),
  transactionReference: z
    .string()
    .trim()
    .max(MAX_RECEIPT_REFERENCE_LENGTH)
    .nullable(),
  transactionType: z.enum(["expense", "income"]),
});

/**
 * Authenticated read-only Server Action for receipt duplicate checking.
 * Derives user identity strictly from the server Supabase session inside
 * detectReceiptDuplicates(). Never accepts a userId from the client and
 * performs zero database writes.
 */
export async function checkReceiptDuplicatesAction(
  rawInput: DuplicateDetectionInput,
): Promise<DuplicateDetectionResult> {
  const normalizedInput = {
    merchantName:
      typeof rawInput?.merchantName === "string" &&
      rawInput.merchantName.trim().length > 0
        ? rawInput.merchantName.trim()
        : null,
    amountPaise:
      typeof rawInput?.amountPaise === "number" &&
      Number.isFinite(rawInput.amountPaise)
        ? rawInput.amountPaise
        : null,
    transactionDate:
      typeof rawInput?.transactionDate === "string" &&
      rawInput.transactionDate.trim().length > 0
        ? rawInput.transactionDate.trim()
        : null,
    transactionReference:
      typeof rawInput?.transactionReference === "string" &&
      rawInput.transactionReference.trim().length > 0
        ? rawInput.transactionReference.trim()
        : null,
    transactionType: rawInput?.transactionType,
  };

  const parsed = duplicateCheckInputSchema.safeParse(normalizedInput);
  if (!parsed.success) {
    return buildDuplicateErrorResult(
      "Duplicate checking could not run because the provided fields are invalid.",
    );
  }

  return detectReceiptDuplicates(parsed.data);
}
