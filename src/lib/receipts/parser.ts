import { buildConfidenceScores } from "./confidence";
import { extractAmountCandidates } from "./patterns/amount";
import { extractDateCandidates } from "./patterns/date";
import { extractMerchantCandidates } from "./patterns/merchant";
import { detectPaymentMethodHint } from "./patterns/payment-method";
import { extractReferenceCandidates } from "./patterns/reference";
import { extractTransactionTime } from "./patterns/time";
import type { ParsedReceipt, ParsedTransactionType } from "./types";
import { normalizeOcrTextLines } from "./validation";

export * from "./types";
export * from "./validation";
export * from "./sanitizer";
export * from "./confidence";

function detectTransactionType(lines: readonly string[]): {
  transactionType: ParsedTransactionType;
  confidence: number;
  warnings: string[];
} {
  const text = lines.join("\n");

  const hasRefundCue =
    /\b(?:refund\s*received|refunded|cashback\s*received|cashback\s*credited|payment\s*reversed|refund)\b/i.test(
      text,
    );

  // Exclude "Cash Received" tender on store receipts and "Received by <Merchant>"
  const sanitizedForIncome = text
    .replace(/\bcash\s+received\b/gi, "")
    .replace(/\breceived\s+by\b/gi, "");

  const hasIncomeCue =
    /\b(?:money\s+received|amount\s+credited|payment\s+received|credited\s+to\s+account|received\s+from|salary\s+credited)\b/i.test(
      sanitizedForIncome,
    ) || /\bcredited\b/i.test(sanitizedForIncome);

  const hasExpenseCue =
    /\b(?:paid\s+to|payment\s+to|payment\s+successful|amount\s+paid|paid\s+amount|grand\s+total|tax\s+invoice|bill\s+from|debited|purchase|total\s+amount|net\s+payable)\b/i.test(
      text,
    ) || /^paid\b/im.test(text);

  if (hasRefundCue && !hasIncomeCue) {
    return {
      transactionType: "refund",
      confidence: 0.88,
      warnings: [
        "Receipt text suggests a refund or cashback rather than a standard expense.",
      ],
    };
  }

  if (hasIncomeCue && !hasExpenseCue) {
    return {
      transactionType: "income",
      confidence: 0.85,
      warnings: [
        "Text suggests an incoming payment; confirm before recording as an expense.",
      ],
    };
  }

  if (hasIncomeCue && hasExpenseCue) {
    return {
      transactionType: "unknown",
      confidence: 0,
      warnings: [
        "Conflicting debit and credit cues detected; select transaction type manually.",
      ],
    };
  }

  if (hasExpenseCue) {
    return {
      transactionType: "expense",
      confidence: 0.92,
      warnings: [],
    };
  }

  return {
    transactionType: "unknown",
    confidence: 0,
    warnings: [],
  };
}

/**
 * Deterministic Indian receipt and UPI screenshot text parser.
 * Performs zero external requests, writes no database records, and never
 * invents missing amounts, dates, or merchants.
 */
export function parseReceiptText(rawText: string): ParsedReceipt {
  const { lines, truncated } = normalizeOcrTextLines(rawText);

  if (lines.length === 0) {
    return {
      merchantName: null,
      amount: null,
      amountPaise: null,
      currency: "INR",
      transactionDate: null,
      transactionTime: null,
      paymentMethodHint: null,
      transactionReference: null,
      transactionType: "unknown",
      confidence: {
        merchant: 0,
        amount: 0,
        date: 0,
        time: 0,
        paymentMethod: 0,
        reference: 0,
        transactionType: 0,
      },
      candidates: {
        amounts: [],
        dates: [],
        merchants: [],
        references: [],
      },
      warnings: ["No readable text detected in the receipt."],
    };
  }

  const amountResult = extractAmountCandidates(lines);
  const dateResult = extractDateCandidates(lines);
  const timeResult = extractTransactionTime(lines);
  const merchantResult = extractMerchantCandidates(lines);
  const paymentResult = detectPaymentMethodHint(lines);
  const referenceResult = extractReferenceCandidates(lines);
  const typeResult = detectTransactionType(lines);

  const warnings: string[] = [];
  if (truncated) {
    warnings.push("Input OCR text exceeded 25,000 characters and was safely truncated.");
  }
  warnings.push(
    ...amountResult.warnings,
    ...dateResult.warnings,
    ...merchantResult.warnings,
    ...referenceResult.warnings,
    ...typeResult.warnings,
  );

  const confidence = buildConfidenceScores({
    amountPrimary: amountResult.primary,
    amountCandidates: amountResult.candidates,
    amountAmbiguous: amountResult.isAmbiguous,
    datePrimary: dateResult.primary,
    dateCandidates: dateResult.candidates,
    timeConfidence: timeResult.confidence,
    merchantPrimary: merchantResult.primary,
    merchantCandidates: merchantResult.candidates,
    paymentMethodConfidence: paymentResult.confidence,
    referencePrimary: referenceResult.primary,
    referenceCandidates: referenceResult.candidates,
    transactionType: typeResult.transactionType,
    transactionTypeConfidence: typeResult.confidence,
  });

  return {
    merchantName: merchantResult.primary?.name ?? null,
    amount: amountResult.primary?.amount ?? null,
    amountPaise: amountResult.primary?.paise ?? null,
    currency: "INR",
    transactionDate: dateResult.primary?.isoDate ?? null,
    transactionTime: timeResult.transactionTime,
    paymentMethodHint: paymentResult.paymentMethodHint,
    transactionReference: referenceResult.primary?.reference ?? null,
    transactionType: typeResult.transactionType,
    confidence,
    candidates: {
      amounts: amountResult.candidates,
      dates: dateResult.candidates,
      merchants: merchantResult.candidates,
      references: referenceResult.candidates,
    },
    warnings: Array.from(new Set(warnings)),
  };
}
