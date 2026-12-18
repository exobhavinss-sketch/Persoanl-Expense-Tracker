import type { ReferenceCandidate } from "../types";
import {
  MAX_CANDIDATES_PER_FIELD,
  MAX_RECEIPT_REFERENCE_LENGTH,
} from "../validation";

const REFERENCE_LABEL_PATTERNS: ReadonlyArray<{
  label: string;
  regex: RegExp;
  score: number;
}> = [
  {
    label: "UPI Transaction ID",
    regex: /\bupi\s*transaction\s*id\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 96,
  },
  {
    label: "UPI Ref No",
    regex: /\bupi\s*ref(?:erence)?(?:\s*(?:no\.?|number|id))?\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 94,
  },
  {
    label: "UTR",
    regex: /\butr(?:\s*(?:no\.?|number|id))?\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 95,
  },
  {
    label: "RRN",
    regex: /\brrn\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 92,
  },
  {
    label: "Bank Reference Number",
    regex: /\bbank\s*ref(?:erence)?(?:\s*(?:no\.?|number|id))?\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 90,
  },
  {
    label: "Transaction Reference",
    regex: /\btransaction\s*ref(?:erence)?(?:\s*(?:no\.?|number|id))?\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 88,
  },
  {
    label: "Transaction ID",
    regex: /\b(?:transaction|txn)\s*id\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 86,
  },
  {
    label: "Reference Number",
    regex: /\bref(?:erence)?\s*(?:no\.?|number)\s*[:#\-–]?\s*([A-Z0-9-]{6,48})?/i,
    score: 82,
  },
];

const EXCLUDED_LINE_PREFIX_REGEX =
  /\b(?:phone|mobile|mob|tel|contact|call|a\/c|acct|account\s*(?:no|number)|card\s*(?:no|number)|otp|cvv|gstin)\b/i;

function isValidReferenceToken(token: string, line: string): boolean {
  const trimmed = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
  if (trimmed.length < 6 || trimmed.length > MAX_RECEIPT_REFERENCE_LENGTH) {
    return false;
  }

  // Must contain at least 4 digits (prevents English words like "Successful" or "Transaction")
  const digitCount = (trimmed.match(/\d/g) ?? []).length;
  if (digitCount < 4) {
    return false;
  }

  // Reject masked placeholders
  if (/^[xX*]{4}/.test(trimmed)) {
    return false;
  }

  // Reject 10-digit Indian phone numbers unless explicitly UPI/UTR/RRN
  if (
    /^[6-9]\d{9}$/.test(trimmed) &&
    !/\b(?:upi|utr|rrn)\b/i.test(line)
  ) {
    return false;
  }

  // Reject 16-digit bare sequences if line mentions card/account
  if (EXCLUDED_LINE_PREFIX_REGEX.test(line)) {
    return false;
  }

  return true;
}

export function extractReferenceCandidates(lines: readonly string[]): {
  primary: ReferenceCandidate | null;
  candidates: ReferenceCandidate[];
  warnings: string[];
} {
  const found: ReferenceCandidate[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    for (const rule of REFERENCE_LABEL_PATTERNS) {
      const match = line.match(rule.regex);
      if (!match) {
        continue;
      }

      const inlineToken = match[1]?.trim() ?? "";
      const nextLineCandidate =
        inlineToken.length === 0 ? (lines[i + 1]?.trim().split(/\s+/)[0] ?? "") : "";
      const token = (inlineToken || nextLineCandidate)
        .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");

      if (token && isValidReferenceToken(token, line)) {
        found.push({
          reference: token,
          label: rule.label,
          score: inlineToken ? rule.score : rule.score - 5,
        });
      }
      break;
    }
  }

  // Deduplicate keeping highest score per reference value
  const byRef = new Map<string, ReferenceCandidate>();
  for (const item of found) {
    const existing = byRef.get(item.reference);
    if (!existing || item.score > existing.score) {
      byRef.set(item.reference, item);
    }
  }

  const sorted = Array.from(byRef.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CANDIDATES_PER_FIELD);

  if (sorted.length === 0) {
    return { primary: null, candidates: [], warnings: [] };
  }

  const top = sorted[0];
  const runnerUp = sorted[1];
  const ambiguous = Boolean(runnerUp && top.score - runnerUp.score <= 4);

  return {
    primary: ambiguous ? null : top,
    candidates: sorted,
    warnings: ambiguous
      ? ["Multiple transaction references detected; confirm the correct reference ID."]
      : [],
  };
}
