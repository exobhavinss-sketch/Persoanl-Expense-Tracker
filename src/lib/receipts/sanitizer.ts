import type { ParsedReceipt, SanitizedReceiptSummary } from "./types";

const REFERENCE_LINE_GUARD =
  /\b(?:upi\s*(?:transaction\s*id|txn\s*id|ref(?:\s*no)?|reference)|utr|rrn|bank\s*ref(?:erence)?(?:\s*(?:no|number))?|transaction\s*(?:id|ref(?:erence)?)|ref(?:erence)?\s*(?:no|number)?)\b/i;

/**
 * Masks payment card numbers, bank account numbers, CVVs, OTPs, and personal
 * phone numbers in text strings while preserving merchant names, amounts, dates,
 * and labeled UPI/bank transaction references.
 */
export function sanitizeSensitiveText(input: string): string {
  if (typeof input !== "string" || input.length === 0) {
    return "";
  }

  const sanitizedLines = input.split(/\r?\n/).map((line) => {
    let out = line;

    // 1. Mask OTP / passcode tokens
    out = out.replace(
      /\b((?:one[\s-]*time[\s-]*password|otp|verification\s*code|passcode|pin)\s*[:#-]?\s*)(\d{4,8})\b/gi,
      "$1[REDACTED]",
    );

    // 2. Mask CVV / CVC tokens
    out = out.replace(
      /\b((?:cvv|cvc|cvv2|security\s*code)\s*[:#-]?\s*)(\d{3,4})\b/gi,
      "$1[REDACTED]",
    );

    // 3. Mask bank account numbers (keep last 4 digits)
    out = out.replace(
      /\b((?:a\/c|acct|account)\s*(?:no\.?|number)?\s*[:#-]?\s*)(?:x+|\*+|\d){4,16}(\d{4})\b/gi,
      "$1XXXX$2",
    );

    // 4. Mask labeled phone numbers (+91 / Mob / Phone / Tel)
    out = out.replace(
      /\b((?:phone|mobile|mob|tel|contact|call)\s*(?:no\.?|number)?\s*[:#-]?\s*)(?:\+?91[\s-]?)?([6-9]\d{9})\b/gi,
      "$1[PHONE REDACTED]",
    );
    out = out.replace(/(?:\+91[\s-]?)[6-9]\d{4}[\s-]?\d{5}\b/g, "[PHONE REDACTED]");

    // 5. Mask 13-19 digit card numbers (with spaces/dashes or continuous digits), preserving last 4
    out = out.replace(
      /\b(?:\d{4}[\s-]){2,3}\d{1,4}[\s-]?(\d{4})\b/g,
      "XXXX-XXXX-XXXX-$1",
    );
    out = out.replace(/(?<!\d)(\d{9,15})(\d{4})(?!\d)/g, (match, _prefix, last4) => {
      if (REFERENCE_LINE_GUARD.test(line)) {
        return match;
      }
      return `XXXX${last4}`;
    });

    // 6. Mask unlabeled standalone Indian 10-digit mobile numbers on non-reference lines
    if (!REFERENCE_LINE_GUARD.test(line)) {
      out = out.replace(/\b[6-9]\d{9}\b/g, "[PHONE REDACTED]");
    }

    return out;
  });

  return sanitizedLines.join("\n").trim();
}

/**
 * Produces a compact, privacy-safe summary object suitable for storing in
 * `public.receipts.extracted_data` (never contains raw OCR text dumps).
 */
export function sanitizeExtractedSummary(
  parsed: ParsedReceipt,
): SanitizedReceiptSummary {
  const safeMerchant = parsed.merchantName
    ? sanitizeSensitiveText(parsed.merchantName).slice(0, 120).trim() || null
    : null;
  const safeReference = parsed.transactionReference
    ? sanitizeSensitiveText(parsed.transactionReference).slice(0, 128).trim() || null
    : null;

  return {
    merchantName: safeMerchant,
    amount: parsed.amount,
    amountPaise: parsed.amountPaise,
    currency: parsed.currency,
    transactionDate: parsed.transactionDate,
    transactionTime: parsed.transactionTime,
    paymentMethodHint: parsed.paymentMethodHint,
    transactionReference: safeReference,
    transactionType: parsed.transactionType,
    confidence: parsed.confidence,
    warnings: parsed.warnings.map((w) => sanitizeSensitiveText(w)),
  };
}
