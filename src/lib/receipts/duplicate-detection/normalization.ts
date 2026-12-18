import { MAX_RECEIPT_REFERENCE_LENGTH } from "@/lib/receipts/validation";

const EXPLICIT_REFERENCE_PREFIX_REGEX =
  /^(?:upi\s*(?:transaction|txn|ref(?:erence)?)?\s*(?:id|no\.?|number)?|utr(?:\s*(?:no\.?|number|id))?|rrn|bank\s*ref(?:erence)?(?:\s*(?:no\.?|number|id))?|transaction\s*(?:id|ref(?:erence)?)|ref(?:erence)?\s*(?:no\.?|number)?)\s*[:#\-–]?\s*/i;

const UPI_PREFIX_REGEX = /^upi[-:\s]+(?=[a-z0-9]{6,}$)/i;

const CONSERVATIVE_LEGAL_SUFFIX_REGEX =
  /\s+\b(?:pvt\.?\s*ltd\.?|private\s+limited|limited|ltd\.?|inc\.?|llp)\b\.?$/i;

/**
 * Conservatively normalizes a transaction reference (UPI Transaction ID / UTR / RRN)
 * without confusing bare phone numbers or masked account strings.
 */
export function normalizeTransactionReference(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  let value = raw.normalize("NFKC").trim();
  if (!value) {
    return null;
  }

  value = value.replace(EXPLICIT_REFERENCE_PREFIX_REGEX, "").trim();
  value = value.replace(UPI_PREFIX_REGEX, "").trim();
  value = value
    .replace(/\s+/g, "")
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");

  if (value.length < 6 || value.length > MAX_RECEIPT_REFERENCE_LENGTH) {
    return null;
  }

  const digitCount = (value.match(/\d/g) ?? []).length;
  if (digitCount < 4) {
    return null;
  }

  if (/^[xX*]{4}/.test(value)) {
    return null;
  }

  return value.toLowerCase();
}

/**
 * Normalizes a merchant name for deterministic comparison while preserving
 * core brand identity words.
 */
export function normalizeMerchantName(
  raw: string | null | undefined,
): string {
  if (typeof raw !== "string") {
    return "";
  }

  let normalized = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  // Strip possessive/contraction apostrophes without splitting ("McDonald's" -> "mcdonalds")
  normalized = normalized.replace(/['’]/g, "");

  // Replace benign separators/punctuation with spaces
  normalized = normalized.replace(/[.,\-_/&+()]+/g, " ");
  normalized = normalized.replace(/\s+/g, " ").trim();

  // Remove conservative legal entity suffixes only when preceding tokens remain
  const withoutSuffix = normalized
    .replace(CONSERVATIVE_LEGAL_SUFFIX_REGEX, "")
    .trim();

  return withoutSuffix.length > 0 ? withoutSuffix : normalized;
}

export function compactMerchantName(raw: string | null | undefined): string {
  return normalizeMerchantName(raw).replace(/\s+/g, "");
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }

  return prev[n];
}

/**
 * Deterministic merchant similarity in [0, 1] combining compacted Levenshtein
 * similarity and token overlap. Returns 1 for equivalent normalized merchants.
 */
export function computeMerchantSimilarity(
  merchantA: string | null | undefined,
  merchantB: string | null | undefined,
): number {
  const canonicalA = normalizeMerchantName(merchantA);
  const canonicalB = normalizeMerchantName(merchantB);

  if (!canonicalA || !canonicalB) {
    return 0;
  }

  const compactA = canonicalA.replace(/\s+/g, "");
  const compactB = canonicalB.replace(/\s+/g, "");

  if (compactA === compactB) {
    return 1;
  }

  const maxLen = Math.max(compactA.length, compactB.length);
  const levSim =
    maxLen > 0
      ? Math.max(0, 1 - levenshteinDistance(compactA, compactB) / maxLen)
      : 0;

  const tokensA = new Set(canonicalA.split(" ").filter(Boolean));
  const tokensB = new Set(canonicalB.split(" ").filter(Boolean));
  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) {
      intersection += 1;
    }
  }
  const union = tokensA.size + tokensB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;

  // Allow strong prefix/containment signal for storefront variants (e.g. "Zomato" vs "Zomato Order"),
  // bounded below 1.0 so exact equality stays distinguishable.
  const minTokens = Math.min(tokensA.size, tokensB.size);
  const subsetBonus =
    minTokens > 0 && intersection === minTokens && Math.min(compactA.length, compactB.length) >= 4
      ? 0.78
      : 0;

  return Math.round(Math.max(levSim, jaccard, subsetBonus) * 100) / 100;
}
