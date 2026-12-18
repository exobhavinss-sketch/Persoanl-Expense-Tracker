import { sanitizeSensitiveText } from "../sanitizer";
import type { MerchantCandidate } from "../types";
import {
  MAX_CANDIDATES_PER_FIELD,
  MAX_RECEIPT_MERCHANT_LENGTH,
} from "../validation";

const MERCHANT_LABEL_PATTERNS: ReadonlyArray<{
  label: string;
  regex: RegExp;
  score: number;
}> = [
  {
    label: "Paid to",
    regex: /^(?:paid\s+to|payment\s+to)\s*[:\-–]?\s*(.*)$/i,
    score: 90,
  },
  {
    label: "Merchant",
    regex: /^(?:merchant(?:\s+name)?)\s*[:\-–]?\s*(.*)$/i,
    score: 88,
  },
  {
    label: "Store",
    regex: /^(?:store(?:\s+name)?|shop(?:\s+name)?|outlet)\s*[:\-–]?\s*(.*)$/i,
    score: 86,
  },
  {
    label: "Bill from",
    regex: /^(?:bill\s+from|invoice\s+from|billed\s+by|restaurant|vendor|payee|received\s+by)\s*[:\-–]?\s*(.*)$/i,
    score: 85,
  },
];

const PAYMENT_APP_OR_GENERIC_BLOCKLIST: ReadonlySet<string> = new Set([
  "google pay",
  "gpay",
  "phonepe",
  "paytm",
  "bhim",
  "bhim upi",
  "samsung wallet",
  "samsung pay",
  "amazon pay",
  "cred",
  "upi",
  "payment successful",
  "payment completed",
  "payment complete",
  "transaction successful",
  "payment pending",
  "payment failed",
  "tax invoice",
  "retail invoice",
  "invoice",
  "bill",
  "bill of supply",
  "receipt",
  "cash memo",
  "customer copy",
  "merchant copy",
  "thank you",
  "visit again",
  "paid",
  "amount",
  "total",
  "grand total",
  "subtotal",
  "sub total",
  "gst",
  "cgst",
  "sgst",
  "cash",
  "debit card",
  "credit card",
  "bank transfer",
  "details",
]);

const NON_MERCHANT_HEADER_REGEX =
  /^(?:gstin|cin|fssai|tel|phone|mob|mobile|date|time|invoice\s*(?:no|id)|bill\s*(?:no|id)|order\s*(?:no|id)|upi\s*(?:id|ref|transaction)|utr|rrn|otp|cvv|a\/c|acct|₹|rs\.?|inr|\d)|\b(?:thank\s*you|visit\s*again|have\s+a\s+nice\s+day)\b/i;

function cleanMerchantCandidate(raw: string): string | null {
  let cleaned = sanitizeSensitiveText(raw)
    .replace(/\s+/g, " ")
    .replace(/^[\s:,\-–|]+|[\s:,\-–|]+$/g, "")
    .trim();

  // Strip trailing currency/date fragments accidentally on same OCR line
  cleaned = cleaned
    .replace(/\s+(?:₹|rs\.?|inr)\s*\d.*$/i, "")
    .trim();

  if (cleaned.length < 2) {
    return null;
  }

  if (!/[A-Za-z]{2}/.test(cleaned)) {
    return null;
  }

  const lower = cleaned.toLowerCase();
  if (PAYMENT_APP_OR_GENERIC_BLOCKLIST.has(lower)) {
    return null;
  }

  if (NON_MERCHANT_HEADER_REGEX.test(cleaned)) {
    return null;
  }

  // Reject pure address headers or phone lines
  if (/^(?:road|street|sector|floor|opp\.|near\s|pin\s*\d)/i.test(cleaned)) {
    return null;
  }

  return cleaned.slice(0, MAX_RECEIPT_MERCHANT_LENGTH).trim();
}

export function extractMerchantCandidates(lines: readonly string[]): {
  primary: MerchantCandidate | null;
  candidates: MerchantCandidate[];
  warnings: string[];
} {
  const found: MerchantCandidate[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    for (const rule of MERCHANT_LABEL_PATTERNS) {
      const match = line.match(rule.regex);
      if (!match) {
        continue;
      }

      const inlineValue = match[1]?.trim() ?? "";
      const rawCandidate = inlineValue.length > 0 ? inlineValue : (lines[i + 1] ?? "");
      const cleaned = cleanMerchantCandidate(rawCandidate);
      if (cleaned) {
        found.push({
          name: cleaned,
          label: rule.label,
          score: inlineValue.length > 0 ? rule.score : rule.score - 6,
        });
      }
      break;
    }
  }

  // Header heuristic on top lines when no explicit label matched strongly
  const headerScanLimit = Math.min(4, lines.length);
  for (let i = 0; i < headerScanLimit; i += 1) {
    const line = lines[i];
    if (/:/.test(line) && /^(?:date|time|amount|total|upi|invoice|bill|ref)/i.test(line)) {
      continue;
    }
    const cleaned = cleanMerchantCandidate(line);
    if (cleaned) {
      found.push({
        name: cleaned,
        label: null,
        score: i === 0 ? 72 : 66 - i * 4,
      });
    }
  }

  // Deduplicate case-insensitively keeping highest score
  const byLowerName = new Map<string, MerchantCandidate>();
  for (const cand of found) {
    const key = cand.name.toLowerCase();
    const existing = byLowerName.get(key);
    if (!existing || cand.score > existing.score) {
      byLowerName.set(key, cand);
    }
  }

  const sorted = Array.from(byLowerName.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CANDIDATES_PER_FIELD);

  if (sorted.length === 0) {
    return { primary: null, candidates: [], warnings: [] };
  }

  const top = sorted[0];
  const runnerUp = sorted[1];
  const tiedAmbiguous = Boolean(runnerUp && top.score - runnerUp.score <= 3 && top.score < 80);

  return {
    primary: tiedAmbiguous ? null : top,
    candidates: sorted,
    warnings: tiedAmbiguous
      ? ["Multiple possible merchant names found; confirm the payee name."]
      : [],
  };
}
