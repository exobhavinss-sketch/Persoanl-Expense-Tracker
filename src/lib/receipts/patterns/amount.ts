import type { AmountCandidate } from "../types";
import {
  MAX_CANDIDATES_PER_FIELD,
  parseIndianAmountTokenToPaise,
} from "../validation";

const PRIMARY_FINAL_LABELS = [
  /\bgrand\s*total\b/i,
  /\bnet\s*(?:payable|amount|total)\b/i,
  /\btotal\s*(?:amount|paid|payable)\b/i,
  /\bamount\s*(?:paid|debited|payable)\b/i,
  /\bpaid\s*amount\b/i,
  /\bfinal\s*(?:total|amount)\b/i,
  /\bbill\s*(?:total|amount)\b/i,
] as const;

const SECONDARY_FINAL_LABELS = [
  /\btotal\b/i,
  /\bamount\b/i,
  /\bpaid\b/i,
  /\bdebited\b/i,
] as const;

const NON_TOTAL_EXCLUSION_PATTERNS = [
  /\bsub[\s-]*total\b/i,
  /\b(?:c|s|i|u)?gst\b/i,
  /\btax(?:es)?\b/i,
  /\bvat\b/i,
  /\bdiscount\b/i,
  /\bsaved?\b/i,
  /\bcash\s*(?:received|tendered|given)\b/i,
  /\btendered\b/i,
  /\bchange(?:\s*returned)?\b/i,
  /\bbalance\b/i,
  /\bround(?:ing)?\s*off\b/i,
  /\bdelivery\s*(?:fee|charge)\b/i,
  /\bpacking\s*charge\b/i,
  /\bservice\s*charge\b/i,
  /\bqty\b/i,
  /\bmrp\b/i,
  /\brate\b/i,
] as const;

const CURRENCY_TOKEN_REGEX =
  /(?:(₹|rs\.?|inr)\s*((?:[0-9Oo]{1,3}(?:,[0-9Oo]{2,3})+|[0-9Oo]{1,10})(?:\s*\.\s*[0-9Oo]{1,2})?))|(?:((?:[0-9Oo]{1,3}(?:,[0-9Oo]{2,3})+|[0-9Oo]{1,10})(?:\s*\.\s*[0-9Oo]{1,2})?)\s*(₹|rs\.?|inr)\b)|((?<![0-9.:/\\-])[0-9Oo]{1,3}(?:,[0-9Oo]{2,3})+(?:\.[0-9Oo]{1,2})?(?![0-9/:.-])|(?<![0-9.:/\\-])[0-9Oo]{1,7}\.[0-9Oo]{2}(?![0-9/:.-]))/gi;

function detectAmountLabel(line: string): {
  label: string | null;
  primaryScore: number;
  excluded: boolean;
} {
  for (const excludedPattern of NON_TOTAL_EXCLUSION_PATTERNS) {
    if (excludedPattern.test(line)) {
      return {
        label: line.match(excludedPattern)?.[0] ?? null,
        primaryScore: -100,
        excluded: true,
      };
    }
  }

  for (const primaryPattern of PRIMARY_FINAL_LABELS) {
    const match = line.match(primaryPattern);
    if (match) {
      return { label: match[0], primaryScore: 65, excluded: false };
    }
  }

  for (const secondaryPattern of SECONDARY_FINAL_LABELS) {
    const match = line.match(secondaryPattern);
    if (match) {
      return { label: match[0], primaryScore: 35, excluded: false };
    }
  }

  return { label: null, primaryScore: 0, excluded: false };
}

function isLikelyIdOrPhoneOrTimestamp(line: string, token: string): boolean {
  const digitsOnly = token.replace(/[Oo]/g, "0").replace(/[^0-9]/g, "");
  // Avoid bare 10+ digit phone/UTR/card integers with no decimal point and no currency marker
  if (
    !token.includes(".") &&
    digitsOnly.length >= 10 &&
    !/₹|rs\.?|inr/i.test(line)
  ) {
    return true;
  }
  if (/\b(?:upi\s*transaction\s*id|utr|rrn|ref(?:\s*no)?|order\s*id|invoice\s*no|bill\s*no|gstin)\b/i.test(line) && !token.includes(".") && !/₹|rs\.?|inr/i.test(line)) {
    return true;
  }
  return false;
}

export function extractAmountCandidates(lines: readonly string[]): {
  primary: AmountCandidate | null;
  candidates: AmountCandidate[];
  isAmbiguous: boolean;
  warnings: string[];
} {
  const rawMatches: AmountCandidate[] = [];

  for (const line of lines) {
    const { label, primaryScore, excluded } = detectAmountLabel(line);
    if (excluded) {
      continue;
    }

    CURRENCY_TOKEN_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CURRENCY_TOKEN_REGEX.exec(line)) !== null) {
      const val = match[2] ?? match[3] ?? match[5] ?? "";
      const hasCurrencySymbol = Boolean(match[1] ?? match[4]);

      if (!val || isLikelyIdOrPhoneOrTimestamp(line, val)) {
        continue;
      }

      const paise = parseIndianAmountTokenToPaise(val);
      if (paise === null) {
        continue;
      }

      // Standalone integer amounts without currency symbol or explicit label are too weak (e.g. "2026" year)
      if (!hasCurrencySymbol && primaryScore === 0 && !val.includes(".")) {
        continue;
      }

      const yearRangeWithoutCurrency =
        !hasCurrencySymbol && !val.includes(".") && paise >= 190_000 && paise <= 210_000;
      if (yearRangeWithoutCurrency && /\b(?:date|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov)\b/i.test(line)) {
        continue;
      }

      let score = primaryScore;
      if (hasCurrencySymbol) score += 25;
      if (val.includes(".")) score += 10;

      // Penalize item lines with quantity * unit price patterns like "2 x 125.00" unless labeled Total
      if (primaryScore === 0 && /\d+\s*[x×*]\s*\d+/i.test(line)) {
        score -= 30;
      }

      if (score <= 0) {
        continue;
      }

      rawMatches.push({
        amount: paise / 100,
        paise,
        rawToken: val.trim(),
        label,
        line,
        score,
      });
    }
  }

  // Deduplicate by identical paise amount keeping highest score
  const bestByPaise = new Map<number, AmountCandidate>();
  for (const candidate of rawMatches) {
    const existing = bestByPaise.get(candidate.paise);
    if (!existing || candidate.score > existing.score) {
      bestByPaise.set(candidate.paise, candidate);
    }
  }

  const sorted = Array.from(bestByPaise.values())
    .sort((a, b) => b.score - a.score || b.paise - a.paise)
    .slice(0, MAX_CANDIDATES_PER_FIELD);

  if (sorted.length === 0) {
    return {
      primary: null,
      candidates: [],
      isAmbiguous: false,
      warnings: [],
    };
  }

  const top = sorted[0];
  const runnerUp = sorted[1];

  // Genuine ambiguity: two DIFFERENT paise totals tie in top score (within <= 5 pts)
  const isAmbiguous = Boolean(runnerUp && top.score - runnerUp.score <= 5);
  const warnings = isAmbiguous
    ? ["Multiple plausible final amounts detected; verify and enter the exact amount."]
    : [];

  return {
    primary: isAmbiguous ? null : top,
    candidates: sorted,
    isAmbiguous,
    warnings,
  };
}
