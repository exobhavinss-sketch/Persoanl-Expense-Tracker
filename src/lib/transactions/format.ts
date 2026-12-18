import type { SpendingType, TransactionType } from "@/lib/transactions/types";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: "Income",
  expense: "Expense",
};

export const SPENDING_TYPE_LABELS: Record<SpendingType, string> = {
  need: "Needs",
  want: "Wants",
  unclassified: "Unclassified",
};

/**
 * Converts a database numeric value (string or number) into integer paise so
 * totals are added without floating point drift.
 */
export function toCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }

  const raw = typeof value === "number" ? value.toFixed(2) : value.trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(raw);

  if (!match) {
    const numeric = Number(raw);
    return Number.isFinite(numeric) ? Math.round(numeric * 100) : 0;
  }

  const sign = match[1] ? -1 : 1;
  const whole = Number.parseInt(match[2], 10);
  const fraction = Number.parseInt(
    (match[3] ?? "").padEnd(2, "0") || "0",
    10,
  );

  return sign * (whole * 100 + fraction);
}

/** Formats paise as Indian Rupees with Indian digit grouping (e.g. ₹1,23,456.78). */
export function formatINRFromCents(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  return inrFormatter.format(safeCents / 100);
}

export function formatAmountForInput(
  value: string | number | null | undefined,
): string {
  const cents = toCents(value);
  return (Math.abs(cents) / 100).toFixed(2);
}

/**
 * Converts a validated positive amount string (up to 2 decimals) into a
 * normalized numeric string for storage, avoiding floating point rounding.
 */
export function normalizeAmountForStorage(value: string): string {
  const [wholeRaw = "0", fractionRaw = ""] = value.trim().split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "") || "0";
  const fraction = fractionRaw.padEnd(2, "0").slice(0, 2);
  return `${whole}.${fraction}`;
}

export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return false;
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Formats a date-only ISO string without timezone drift (e.g. 18 Dec 2026). */
export function formatTransactionDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }

  const [year, month, day] = isoDate.split("-").map((part) => Number(part));
  const date = new Date(Date.UTC(year, month - 1, day));

  return dateFormatter.format(date);
}

/** Today's local calendar date as YYYY-MM-DD for date inputs. */
export function getTodayInputDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function toSpendingType(value: unknown): SpendingType | null {
  if (value === "need" || value === "want" || value === "unclassified") {
    return value;
  }

  return null;
}
