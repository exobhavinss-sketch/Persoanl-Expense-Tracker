export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export type DateRange = Readonly<{
  startDate: string;
  endDate: string;
}>;

export type BudgetLifecycle = "upcoming" | "active" | "ended";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDateParts(
  value: string,
): readonly [number, number, number] | null {
  const match = ISO_DATE_PATTERN.exec(value);

  if (!match) {
    return null;
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return [year, month, day];
}

export function isValidIsoDateString(value: string): boolean {
  return parseIsoDateParts(value) !== null;
}

function toIsoDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns the first usable IANA timezone from the profile value, falling back
 * to Asia/Kolkata and then UTC if the stored timezone is invalid.
 */
export function resolveTimeZone(timeZone?: string | null): string {
  const normalized = timeZone?.trim();
  const candidates = normalized
    ? [normalized, DEFAULT_TIMEZONE, "UTC"]
    : [DEFAULT_TIMEZONE, "UTC"];

  for (const candidate of candidates) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format();
      return candidate;
    } catch {
      // Try the next safe timezone fallback.
    }
  }

  return "UTC";
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in the profile's IANA timezone so
 * server-rendered budget status matches the user's local day. Falls back to
 * Asia/Kolkata, then UTC if the stored timezone is invalid.
 */
export function getTodayInTimeZone(timeZone?: string | null): string {
  const resolved = resolveTimeZone(timeZone);

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: resolved,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = formatter.formatToParts(new Date());
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;

    if (year && month && day) {
      const iso = `${year}-${month}-${day}`;

      if (isValidIsoDateString(iso)) {
        return iso;
      }
    }
  } catch {
    // Fall through to the server-local fallback below.
  }

  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function addDays(dateIso: string, days: number): string {
  const parts = parseIsoDateParts(dateIso);

  if (!parts) {
    return dateIso;
  }

  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

/** Monday start, matching Postgres `date_trunc('week', …)`. */
export function getWeekStart(dateIso: string): string {
  const parts = parseIsoDateParts(dateIso);

  if (!parts) {
    return dateIso;
  }

  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const weekday = date.getUTCDay();
  const offset = (weekday + 6) % 7;
  return addDays(dateIso, -offset);
}

export function getWeekRange(dateIso: string): DateRange {
  const startDate = getWeekStart(dateIso);
  return { startDate, endDate: addDays(startDate, 6) };
}

export function getMonthStart(dateIso: string): string {
  const parts = parseIsoDateParts(dateIso);

  if (!parts) {
    return dateIso;
  }

  return `${String(parts[0]).padStart(4, "0")}-${String(parts[1]).padStart(2, "0")}-01`;
}

export function getMonthRange(dateIso: string): DateRange {
  const parts = parseIsoDateParts(dateIso);

  if (!parts) {
    return { startDate: dateIso, endDate: dateIso };
  }

  const startDate = `${String(parts[0]).padStart(4, "0")}-${String(parts[1]).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(parts[0], parts[1], 0)).getUTCDate();
  const endDate = `${String(parts[0]).padStart(4, "0")}-${String(parts[1]).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { startDate, endDate };
}

export function getBudgetPeriodDates(
  period: "weekly" | "monthly",
  today: string,
): DateRange {
  return period === "weekly" ? getWeekRange(today) : getMonthRange(today);
}

export function isDateInInclusiveRange(
  dateIso: string,
  startDate: string,
  endDate: string,
): boolean {
  return dateIso >= startDate && dateIso <= endDate;
}

export function getBudgetLifecycle(
  startDate: string,
  endDate: string,
  today: string,
): BudgetLifecycle {
  if (today < startDate) {
    return "upcoming";
  }

  if (today > endDate) {
    return "ended";
  }

  return "active";
}

/** Chronological ISO-week ranges ending with the week containing `today`. */
export function getRecentWeekRanges(
  today: string,
  count: number,
): DateRange[] {
  const safeCount = Math.max(1, Math.floor(count));
  const weeks: DateRange[] = [];
  let weekStart = getWeekStart(today);

  for (let index = 0; index < safeCount; index += 1) {
    weeks.push({ startDate: weekStart, endDate: addDays(weekStart, 6) });
    weekStart = addDays(weekStart, -7);
  }

  return weeks.reverse();
}

/** Month starts (YYYY-MM-01) for the most recent `count` months, oldest first. */
export function getRecentMonthStarts(today: string, count: number): string[] {
  const parts = parseIsoDateParts(today);
  const safeCount = Math.max(1, Math.floor(count));

  if (!parts) {
    return [];
  }

  const months: string[] = [];

  for (let index = safeCount - 1; index >= 0; index -= 1) {
    const date = new Date(Date.UTC(parts[0], parts[1] - 1 - index, 1));
    months.push(toIsoDate(date));
  }

  return months;
}

const dayMonthFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});

const monthShortFormatter = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

const monthYearFormatter = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function utcDateFromIso(dateIso: string): Date | null {
  const parts = parseIsoDateParts(dateIso);

  if (!parts) {
    return null;
  }

  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

/** e.g. `01 Dec` — safe for date-only strings without timezone drift. */
export function formatDayMonth(dateIso: string): string {
  const date = utcDateFromIso(dateIso);
  return date ? dayMonthFormatter.format(date) : dateIso;
}

/** e.g. `Dec 26` for compact chart labels. */
export function formatMonthShort(dateIso: string): string {
  const date = utcDateFromIso(dateIso);
  return date ? monthShortFormatter.format(date) : dateIso;
}

/** e.g. `December 2026`. */
export function formatMonthYear(dateIso: string): string {
  const date = utcDateFromIso(dateIso);
  return date ? monthYearFormatter.format(date) : dateIso;
}
