import { isValidIsoDate } from "@/lib/transactions/format";
import type { DateCandidate } from "../types";
import {
  MAX_CANDIDATES_PER_FIELD,
  MAX_RECEIPT_YEAR,
  MIN_RECEIPT_YEAR,
} from "../validation";

const MONTH_MAP: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const PREFERRED_DATE_LABELS = [
  /\btransaction\s*date\b/i,
  /\btxn\s*date\b/i,
  /\bpayment\s*date\b/i,
  /\bpaid\s*on\b/i,
  /\bbill\s*date\b/i,
  /\binvoice\s*date\b/i,
  /\bdate\b/i,
] as const;

const SECONDARY_DATE_LABELS = [
  /\bdue\s*date\b/i,
  /\bdelivery\s*date\b/i,
  /\bprint(?:ed)?\s*(?:on|date)\b/i,
  /\bexpir(?:y|es)\b/i,
] as const;

function buildValidIso(
  year: number,
  month: number,
  day: number,
): string | null {
  if (year < MIN_RECEIPT_YEAR || year > MAX_RECEIPT_YEAR) {
    return null;
  }
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isValidIsoDate(iso) ? iso : null;
}

function expandTwoDigitYear(yy: number): number {
  return 2000 + yy;
}

function detectDateLabelScore(line: string): {
  label: string | null;
  bonus: number;
} {
  for (const secondary of SECONDARY_DATE_LABELS) {
    const match = line.match(secondary);
    if (match) {
      return { label: match[0], bonus: -30 };
    }
  }
  for (let i = 0; i < PREFERRED_DATE_LABELS.length; i += 1) {
    const match = line.match(PREFERRED_DATE_LABELS[i]);
    if (match) {
      // Specific labels (transaction/payment date) score higher than generic "Date"
      return { label: match[0], bonus: i <= 3 ? 35 : 20 };
    }
  }
  return { label: null, bonus: 0 };
}

export function extractDateCandidates(lines: readonly string[]): {
  primary: DateCandidate | null;
  candidates: DateCandidate[];
  hasInvalidDateMention: boolean;
  warnings: string[];
} {
  const matches: DateCandidate[] = [];
  let hasInvalidDateMention = false;

  const isoRegex = /\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/g;
  const numericRegex = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g;
  const dmyMonthRegex =
    /\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[,\s]+(\d{2,4})\b/gi;
  const mdyMonthRegex =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{2,4})\b/gi;

  for (const line of lines) {
    const { label, bonus } = detectDateLabelScore(line);

    // 1. ISO dates YYYY-MM-DD / YYYY/MM/DD
    isoRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = isoRegex.exec(line)) !== null) {
      const iso = buildValidIso(Number(m[1]), Number(m[2]), Number(m[3]));
      if (iso) {
        matches.push({
          isoDate: iso,
          rawToken: m[0],
          label,
          ambiguousDayMonth: false,
          score: 70 + bonus,
        });
      } else {
        hasInvalidDateMention = true;
      }
    }

    // 2. Named month DD MMM YYYY (Indian standard)
    dmyMonthRegex.lastIndex = 0;
    while ((m = dmyMonthRegex.exec(line)) !== null) {
      const day = Number(m[1]);
      const month = MONTH_MAP[m[2].toLowerCase()];
      const rawYear = Number(m[3]);
      const year = m[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
      const iso = month ? buildValidIso(year, month, day) : null;
      if (iso) {
        matches.push({
          isoDate: iso,
          rawToken: m[0],
          label,
          ambiguousDayMonth: false,
          score: (m[3].length === 4 ? 75 : 55) + bonus,
        });
      } else {
        hasInvalidDateMention = true;
      }
    }

    // 3. Named month MMM DD, YYYY
    mdyMonthRegex.lastIndex = 0;
    while ((m = mdyMonthRegex.exec(line)) !== null) {
      const month = MONTH_MAP[m[1].toLowerCase()];
      const day = Number(m[2]);
      const rawYear = Number(m[3]);
      const year = m[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
      const iso = month ? buildValidIso(year, month, day) : null;
      if (iso) {
        matches.push({
          isoDate: iso,
          rawToken: m[0],
          label,
          ambiguousDayMonth: false,
          score: (m[3].length === 4 ? 72 : 52) + bonus,
        });
      } else {
        hasInvalidDateMention = true;
      }
    }

    // 4. Numeric DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (prefer Indian DD/MM/YYYY)
    numericRegex.lastIndex = 0;
    while ((m = numericRegex.exec(line)) !== null) {
      if (/^\d{4}[-/]/.test(m[0])) {
        continue;
      }
      const p1 = Number(m[1]);
      const p2 = Number(m[2]);
      const rawYear = Number(m[3]);
      if (m[3].length === 3) {
        continue;
      }
      const year = m[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;

      const dmyIso = buildValidIso(year, p2, p1);
      if (dmyIso) {
        const ambiguousDayMonth = p1 <= 12 && p2 <= 12 && p1 !== p2;
        matches.push({
          isoDate: dmyIso,
          rawToken: m[0],
          label,
          ambiguousDayMonth,
          score: (m[3].length === 4 ? 65 : 48) + bonus - (ambiguousDayMonth ? 5 : 0),
        });
      } else {
        hasInvalidDateMention = true;
      }
    }
  }

  // Deduplicate by isoDate keeping highest score
  const byIso = new Map<string, DateCandidate>();
  for (const item of matches) {
    const existing = byIso.get(item.isoDate);
    if (!existing || item.score > existing.score) {
      byIso.set(item.isoDate, item);
    }
  }

  const sorted = Array.from(byIso.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CANDIDATES_PER_FIELD);

  if (sorted.length === 0) {
    return {
      primary: null,
      candidates: [],
      hasInvalidDateMention,
      warnings: hasInvalidDateMention
        ? ["Found a date-like value that is not a valid calendar date."]
        : [],
    };
  }

  const warnings: string[] = [];
  const top = sorted[0];
  const runnerUp = sorted[1];

  if (top.ambiguousDayMonth) {
    warnings.push(
      `Interpreted numeric date "${top.rawToken}" using Indian DD/MM/YYYY format (${top.isoDate}).`,
    );
  }
  if (runnerUp && top.score - runnerUp.score <= 5) {
    warnings.push("Multiple dates found on receipt; confirm the transaction date.");
  }

  const isTiedDifferentDates = Boolean(runnerUp && top.score - runnerUp.score <= 2);

  return {
    primary: isTiedDifferentDates ? null : top,
    candidates: sorted,
    hasInvalidDateMention,
    warnings,
  };
}
