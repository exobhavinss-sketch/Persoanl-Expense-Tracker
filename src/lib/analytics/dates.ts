import {
  addDays,
  formatDayMonth,
  formatMonthShort,
  formatMonthYear,
  getMonthRange,
  getMonthStart,
  getTodayInTimeZone,
  getWeekStart,
  isValidIsoDateString,
} from "@/lib/budgets/dates";
import { formatTransactionDate } from "@/lib/transactions/format";
import type {
  AnalyticsDateRange,
  AnalyticsGrain,
  AnalyticsPreset,
} from "./types";

export const MIN_ANALYTICS_DATE = "2000-01-01";
export const MAX_ANALYTICS_DATE = "2100-12-31";

export const ANALYTICS_PRESET_LABELS: Record<AnalyticsPreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  this_week: "This Week",
  last_week: "Last Week",
  this_month: "This Month",
  last_month: "Last Month",
  last_3_months: "Last 3 Months",
  last_6_months: "Last 6 Months",
  this_year: "This Year",
  last_year: "Last Year",
  all_time: "All Time",
  custom: "Custom Range",
};

export const ANALYTICS_GRAIN_LABELS: Record<AnalyticsGrain, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

function parseParts(dateIso: string): readonly [number, number, number] | null {
  if (!isValidIsoDateString(dateIso)) {
    return null;
  }

  const [y, m, d] = dateIso.split("-").map((part) => Number.parseInt(part, 10));
  return [y, m, d];
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getMonthEnd(dateIso: string): string {
  return getMonthRange(dateIso).endDate;
}

export function shiftMonths(dateIso: string, deltaMonths: number): string {
  const parts = parseParts(dateIso);

  if (!parts) {
    return dateIso;
  }

  const shiftedFirst = new Date(Date.UTC(parts[0], parts[1] - 1 + deltaMonths, 1));
  const targetYear = shiftedFirst.getUTCFullYear();
  const targetMonth = shiftedFirst.getUTCMonth() + 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return toIsoDate(targetYear, targetMonth, Math.min(parts[2], maxDay));
}

export function getYearRange(year: number): AnalyticsDateRange {
  return {
    startDate: `${String(year).padStart(4, "0")}-01-01`,
    endDate: `${String(year).padStart(4, "0")}-12-31`,
  };
}

export function diffDaysInclusive(startDate: string, endDate: string): number {
  const start = parseParts(startDate);
  const end = parseParts(endDate);

  if (!start || !end) {
    return 1;
  }

  const startMs = Date.UTC(start[0], start[1] - 1, start[2]);
  const endMs = Date.UTC(end[0], end[1] - 1, end[2]);
  return Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
}

export function resolvePresetRange(
  preset: AnalyticsPreset,
  today: string,
  customFrom?: string,
  customTo?: string,
  allTimeEarliestDate?: string | null,
): AnalyticsDateRange {
  const parts = parseParts(today) ?? [2026, 1, 1];
  const currentYear = parts[0];

  switch (preset) {
    case "today":
      return { startDate: today, endDate: today };
    case "yesterday": {
      const yesterday = addDays(today, -1);
      return { startDate: yesterday, endDate: yesterday };
    }
    case "this_week": {
      const startDate = getWeekStart(today);
      return { startDate, endDate: addDays(startDate, 6) };
    }
    case "last_week": {
      const thisWeekStart = getWeekStart(today);
      const startDate = addDays(thisWeekStart, -7);
      return { startDate, endDate: addDays(startDate, 6) };
    }
    case "this_month":
      return getMonthRange(today);
    case "last_month": {
      const prevMonthAnchor = shiftMonths(getMonthStart(today), -1);
      return getMonthRange(prevMonthAnchor);
    }
    case "last_3_months": {
      const startDate = getMonthStart(shiftMonths(getMonthStart(today), -2));
      return { startDate, endDate: getMonthEnd(today) };
    }
    case "last_6_months": {
      const startDate = getMonthStart(shiftMonths(getMonthStart(today), -5));
      return { startDate, endDate: getMonthEnd(today) };
    }
    case "this_year":
      return getYearRange(currentYear);
    case "last_year":
      return getYearRange(currentYear - 1);
    case "all_time": {
      const earliest =
        allTimeEarliestDate && isValidIsoDateString(allTimeEarliestDate)
          ? allTimeEarliestDate
          : getMonthStart(today);
      const endDate = today >= earliest ? today : earliest;
      return { startDate: earliest, endDate };
    }
    case "custom": {
      if (
        customFrom &&
        customTo &&
        isValidIsoDateString(customFrom) &&
        isValidIsoDateString(customTo) &&
        customFrom <= customTo
      ) {
        return { startDate: customFrom, endDate: customTo };
      }

      return getMonthRange(today);
    }
  }
}

/**
 * Computes the previous equivalent comparison period for a resolved range.
 * Calendar-aligned presets compare against the matching prior calendar unit
 * (month vs prior month, year vs prior year) while arbitrary/day/week ranges
 * shift back by the exact inclusive span in days.
 */
export function getPreviousEquivalentRange(
  preset: AnalyticsPreset,
  range: AnalyticsDateRange,
): AnalyticsDateRange | null {
  if (preset === "all_time") {
    return null;
  }

  if (preset === "this_month" || preset === "last_month") {
    return getMonthRange(shiftMonths(getMonthStart(range.startDate), -1));
  }

  if (preset === "last_3_months") {
    const startDate = getMonthStart(shiftMonths(getMonthStart(range.startDate), -3));
    const endDate = getMonthEnd(shiftMonths(getMonthStart(range.startDate), -1));
    return { startDate, endDate };
  }

  if (preset === "last_6_months") {
    const startDate = getMonthStart(shiftMonths(getMonthStart(range.startDate), -6));
    const endDate = getMonthEnd(shiftMonths(getMonthStart(range.startDate), -1));
    return { startDate, endDate };
  }

  if (preset === "this_year" || preset === "last_year") {
    const parts = parseParts(range.startDate);
    if (parts) {
      return getYearRange(parts[0] - 1);
    }
  }

  const days = diffDaysInclusive(range.startDate, range.endDate);
  const previousEnd = addDays(range.startDate, -1);
  const previousStart = addDays(previousEnd, -(days - 1));

  if (previousStart < MIN_ANALYTICS_DATE) {
    return null;
  }

  return { startDate: previousStart, endDate: previousEnd };
}

export function getDefaultGrainForPreset(
  preset: AnalyticsPreset,
  range: AnalyticsDateRange,
): AnalyticsGrain {
  if (preset === "today" || preset === "yesterday" || preset === "this_week" || preset === "last_week") {
    return "daily";
  }

  if (preset === "this_month" || preset === "last_month") {
    return "daily";
  }

  const days = diffDaysInclusive(range.startDate, range.endDate);

  if (days <= 45) {
    return "daily";
  }

  if (days <= 120) {
    return "weekly";
  }

  if (days <= 1100) {
    return "monthly";
  }

  return "yearly";
}

export function formatReportingPeriodLabel(
  preset: AnalyticsPreset,
  range: AnalyticsDateRange,
): string {
  if (preset === "all_time") {
    return range.startDate === range.endDate
      ? `All time (${formatTransactionDate(range.startDate)})`
      : `All time (${formatTransactionDate(range.startDate)} – ${formatTransactionDate(range.endDate)})`;
  }

  if (range.startDate === range.endDate) {
    return formatTransactionDate(range.startDate);
  }

  if (preset === "this_month" || preset === "last_month") {
    return `${formatMonthYear(range.startDate)} (${formatTransactionDate(range.startDate)} – ${formatTransactionDate(range.endDate)})`;
  }

  return `${formatTransactionDate(range.startDate)} – ${formatTransactionDate(range.endDate)}`;
}

export function getBucketKeyForDate(
  dateIso: string,
  grain: AnalyticsGrain,
): string {
  switch (grain) {
    case "daily":
      return dateIso;
    case "weekly":
      return getWeekStart(dateIso);
    case "monthly":
      return getMonthStart(dateIso);
    case "yearly":
      return `${dateIso.slice(0, 4)}-01-01`;
  }
}

export function formatBucketLabel(
  bucketKey: string,
  grain: AnalyticsGrain,
): string {
  switch (grain) {
    case "daily":
    case "weekly":
      return formatDayMonth(bucketKey);
    case "monthly":
      return formatMonthShort(bucketKey);
    case "yearly":
      return bucketKey.slice(0, 4);
  }
}

const MAX_ENUMERATED_BUCKETS = 366;

/**
 * Generates ordered bucket keys across [startDate, endDate] up to a safe cap
 * so bounded daily/weekly/monthly/yearly charts display zero-activity intervals
 * accurately without risking unbounded memory allocation on giant spans.
 */
export function enumerateBucketsInRange(
  range: AnalyticsDateRange,
  grain: AnalyticsGrain,
): string[] {
  const keys: string[] = [];
  let cursor = getBucketKeyForDate(range.startDate, grain);
  const endKey = getBucketKeyForDate(range.endDate, grain);

  while (cursor <= endKey && keys.length < MAX_ENUMERATED_BUCKETS) {
    keys.push(cursor);

    if (grain === "daily") {
      cursor = addDays(cursor, 1);
    } else if (grain === "weekly") {
      cursor = addDays(cursor, 7);
    } else if (grain === "monthly") {
      cursor = getMonthStart(shiftMonths(cursor, 1));
    } else {
      const year = Number.parseInt(cursor.slice(0, 4), 10) + 1;
      cursor = `${String(year).padStart(4, "0")}-01-01`;
    }
  }

  return keys;
}

export function getAnalyticsAnchors(timeZone?: string | null): {
  today: string;
  currentMonthRange: AnalyticsDateRange;
  previousMonthRange: AnalyticsDateRange;
  currentYearRange: AnalyticsDateRange;
  previousYearRange: AnalyticsDateRange;
} {
  const today = getTodayInTimeZone(timeZone);
  const currentMonthRange = getMonthRange(today);
  const previousMonthRange = getMonthRange(
    shiftMonths(currentMonthRange.startDate, -1),
  );
  const currentYear = Number.parseInt(today.slice(0, 4), 10);

  return {
    today,
    currentMonthRange,
    previousMonthRange,
    currentYearRange: getYearRange(currentYear),
    previousYearRange: getYearRange(currentYear - 1),
  };
}

export function minIsoDate(a: string, b: string): string {
  return a <= b ? a : b;
}

export function maxIsoDate(a: string, b: string): string {
  return a >= b ? a : b;
}
