import {
  addDays,
  formatDayMonth,
  formatMonthShort,
  formatMonthYear,
  getMonthRange,
  getWeekStart,
  isDateInInclusiveRange,
  isValidIsoDateString,
} from "@/lib/budgets/dates";

function countDaysInclusive(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.round((endUtc - startUtc) / 86_400_000) + 1);
}
import { roundOneDecimal } from "@/lib/analytics/calculations";
import { formatAmountForInput, toCents, toSpendingType } from "@/lib/transactions/format";
import type { PaymentMethodOption } from "@/lib/transactions/types";
import {
  FOOD_CATEGORY_COLORS,
  FOOD_CATEGORY_LABELS,
  FOOD_CATEGORY_VALUES,
  FOOD_DATE_PRESET_LABELS,
  FOOD_TYPE_LABELS,
  FOOD_TYPE_VALUES,
  MEAL_TYPE_LABELS,
  MEAL_TYPE_VALUES,
  type FoodCategory,
  type FoodCategoryBreakdownItem,
  type FoodCategoryRecord,
  type FoodChartPoint,
  type FoodDateRange,
  type FoodDetailsDbRow,
  type FoodExpenseItem,
  type FoodFilterState,
  type FoodPageData,
  type FoodSummaryMetrics,
  type FoodTransactionDbRow,
  type FoodType,
  type MealBreakdownItem,
  type MealType,
} from "./types";
import { FOOD_HISTORY_PAGE_SIZE, getPreviousMonthRangeIso } from "./validation";
import { buildFoodInsights } from "./insights";

function toFoodCategory(value: string | null | undefined): FoodCategory | null {
  if (!value) {
    return null;
  }
  return (FOOD_CATEGORY_VALUES as readonly string[]).includes(value)
    ? (value as FoodCategory)
    : null;
}

function toMealType(value: string | null | undefined): MealType | null {
  if (!value) {
    return null;
  }
  return (MEAL_TYPE_VALUES as readonly string[]).includes(value)
    ? (value as MealType)
    : null;
}

function toFoodType(value: string | null | undefined): FoodType | null {
  if (!value) {
    return null;
  }
  return (FOOD_TYPE_VALUES as readonly string[]).includes(value)
    ? (value as FoodType)
    : null;
}

function formatFullDayLabel(isoDate: string): string {
  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  const date = new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr)),
  );
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function joinFoodExpenseItems(
  transactions: readonly FoodTransactionDbRow[],
  detailsByTxId: ReadonlyMap<string, FoodDetailsDbRow>,
  categoryMap: ReadonlyMap<string, FoodCategoryRecord>,
  foodCategoryIds: ReadonlySet<string>,
  paymentMap: ReadonlyMap<string, PaymentMethodOption>,
): FoodExpenseItem[] {
  const seenIds = new Set<string>();
  const items: FoodExpenseItem[] = [];

  for (const tx of transactions) {
    if (tx.transaction_type !== "expense") {
      continue;
    }

    if (seenIds.has(tx.id)) {
      continue;
    }

    const details = detailsByTxId.get(tx.id);
    const isFoodCategory =
      tx.category_id !== null && foodCategoryIds.has(tx.category_id);

    if (!details && !isFoodCategory) {
      continue;
    }

    seenIds.add(tx.id);

    const amountCents = toCents(tx.amount);
    if (amountCents <= 0 || !isValidIsoDateString(tx.transaction_date)) {
      continue;
    }

    const category = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
    const paymentMethod = tx.payment_method_id
      ? paymentMap.get(tx.payment_method_id)
      : undefined;

    const foodCategory = toFoodCategory(details?.food_category);
    const mealType = toMealType(details?.meal_type);
    const foodType = toFoodType(details?.food_type);

    items.push({
      id: tx.id,
      amount: formatAmountForInput(tx.amount),
      amountCents,
      categoryId: tx.category_id,
      categoryName: category?.name ?? "Food",
      categoryIcon: category?.icon ?? "utensils",
      paymentMethodId: tx.payment_method_id,
      paymentMethodName: paymentMethod?.name ?? "Unspecified",
      spendingType: toSpendingType(tx.spending_type) ?? "unclassified",
      merchantName: tx.merchant_name,
      description: tx.description,
      date: tx.transaction_date,
      time: tx.transaction_time,
      txNotes: tx.notes,
      createdAt: tx.created_at,
      hasFoodDetails: Boolean(details),
      foodCategory,
      foodCategoryLabel: foodCategory
        ? FOOD_CATEGORY_LABELS[foodCategory]
        : "Details not added",
      mealType,
      mealTypeLabel: mealType ? MEAL_TYPE_LABELS[mealType] : "Unspecified",
      foodType,
      foodTypeLabel: foodType ? FOOD_TYPE_LABELS[foodType] : null,
      foodItem: details?.food_item ?? null,
      restaurantName: details?.restaurant_name ?? null,
      quantity:
        details?.quantity !== null && details?.quantity !== undefined
          ? String(details.quantity)
          : null,
      foodNotes: details?.notes ?? null,
    });
  }

  return items;
}

export function buildFoodSummaryMetrics(
  allFoodItems: readonly FoodExpenseItem[],
  rangeItems: readonly FoodExpenseItem[],
  today: string,
  resolvedRange: FoodDateRange,
): FoodSummaryMetrics {
  const weekStart = getWeekStart(today);
  const weekEnd = addDays(weekStart, 6);
  const monthRange = getMonthRange(today);

  let todaySpentCents = 0;
  let todayCount = 0;
  let weekSpentCents = 0;
  let weekCount = 0;
  let monthSpentCents = 0;
  let monthCount = 0;

  for (const item of allFoodItems) {
    if (item.date === today) {
      todaySpentCents += item.amountCents;
      todayCount += 1;
    }
    if (isDateInInclusiveRange(item.date, weekStart, weekEnd)) {
      weekSpentCents += item.amountCents;
      weekCount += 1;
    }
    if (
      isDateInInclusiveRange(
        item.date,
        monthRange.startDate,
        monthRange.endDate,
      )
    ) {
      monthSpentCents += item.amountCents;
      monthCount += 1;
    }
  }

  let rangeTotalCents = 0;
  const dayTotals = new Map<string, { spentCents: number; count: number }>();

  for (const item of rangeItems) {
    rangeTotalCents += item.amountCents;
    const existing = dayTotals.get(item.date) ?? { spentCents: 0, count: 0 };
    existing.spentCents += item.amountCents;
    existing.count += 1;
    dayTotals.set(item.date, existing);
  }

  const effectiveEnd =
    resolvedRange.endDate > today && resolvedRange.startDate <= today
      ? today
      : resolvedRange.endDate;
  const rawDaySpan = countDaysInclusive(resolvedRange.startDate, effectiveEnd);
  const rangeDayCount = Math.max(1, rawDaySpan);
  const averageDailyCents =
    rangeItems.length > 0 ? Math.round(rangeTotalCents / rangeDayCount) : 0;

  let highestDay: FoodSummaryMetrics["highestDay"] = null;
  for (const [date, entry] of dayTotals.entries()) {
    if (
      !highestDay ||
      entry.spentCents > highestDay.spentCents ||
      (entry.spentCents === highestDay.spentCents && date > highestDay.date)
    ) {
      highestDay = {
        date,
        label: formatFullDayLabel(date),
        spentCents: entry.spentCents,
        count: entry.count,
      };
    }
  }

  return {
    todaySpentCents,
    todayCount,
    weekSpentCents,
    weekCount,
    monthSpentCents,
    monthCount,
    rangeTotalCents,
    rangeCount: rangeItems.length,
    averageDailyCents,
    rangeDayCount,
    highestDay,
  };
}

export function buildDailyFoodSeries(
  rangeItems: readonly FoodExpenseItem[],
  resolvedRange: FoodDateRange,
): FoodChartPoint[] {
  const buckets = new Map<string, { spentCents: number; count: number }>();
  for (const item of rangeItems) {
    const existing = buckets.get(item.date) ?? { spentCents: 0, count: 0 };
    existing.spentCents += item.amountCents;
    existing.count += 1;
    buckets.set(item.date, existing);
  }

  const span = countDaysInclusive(resolvedRange.startDate, resolvedRange.endDate);
  if (span <= 62) {
    const points: FoodChartPoint[] = [];
    for (let i = 0; i < span; i += 1) {
      const date = addDays(resolvedRange.startDate, i);
      const entry = buckets.get(date) ?? { spentCents: 0, count: 0 };
      points.push({
        key: date,
        label: formatDayMonth(date),
        fullLabel: formatFullDayLabel(date),
        spentCents: entry.spentCents,
        count: entry.count,
      });
    }
    return points;
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, entry]) => ({
      key: date,
      label: formatDayMonth(date),
      fullLabel: formatFullDayLabel(date),
      spentCents: entry.spentCents,
      count: entry.count,
    }));
}

export function buildWeeklyFoodSeries(
  rangeItems: readonly FoodExpenseItem[],
  resolvedRange: FoodDateRange,
): FoodChartPoint[] {
  const buckets = new Map<string, { spentCents: number; count: number }>();

  for (const item of rangeItems) {
    const weekStart = getWeekStart(item.date);
    const existing = buckets.get(weekStart) ?? { spentCents: 0, count: 0 };
    existing.spentCents += item.amountCents;
    existing.count += 1;
    buckets.set(weekStart, existing);
  }

  const firstWeek = getWeekStart(resolvedRange.startDate);
  const lastWeek = getWeekStart(resolvedRange.endDate);
  const weekCount = Math.floor(countDaysInclusive(firstWeek, lastWeek) / 7) + 1;

  if (weekCount <= 53) {
    const points: FoodChartPoint[] = [];
    let cursor = firstWeek;
    while (cursor <= lastWeek) {
      const weekEnd = addDays(cursor, 6);
      const entry = buckets.get(cursor) ?? { spentCents: 0, count: 0 };
      points.push({
        key: cursor,
        label: formatDayMonth(cursor),
        fullLabel: `${formatDayMonth(cursor)} – ${formatDayMonth(weekEnd)}`,
        spentCents: entry.spentCents,
        count: entry.count,
      });
      cursor = addDays(cursor, 7);
    }
    return points;
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, entry]) => {
      const weekEnd = addDays(weekStart, 6);
      return {
        key: weekStart,
        label: formatDayMonth(weekStart),
        fullLabel: `${formatDayMonth(weekStart)} – ${formatDayMonth(weekEnd)}`,
        spentCents: entry.spentCents,
        count: entry.count,
      };
    });
}

export function buildMonthlyFoodSeries(
  rangeItems: readonly FoodExpenseItem[],
  resolvedRange: FoodDateRange,
): FoodChartPoint[] {
  const buckets = new Map<string, { spentCents: number; count: number }>();
  for (const item of rangeItems) {
    const monthKey = `${item.date.slice(0, 7)}-01`;
    const existing = buckets.get(monthKey) ?? { spentCents: 0, count: 0 };
    existing.spentCents += item.amountCents;
    existing.count += 1;
    buckets.set(monthKey, existing);
  }

  const points: FoodChartPoint[] = [];
  const startYear = Number(resolvedRange.startDate.slice(0, 4));
  const startMonth = Number(resolvedRange.startDate.slice(5, 7));
  const endYear = Number(resolvedRange.endDate.slice(0, 4));
  const endMonth = Number(resolvedRange.endDate.slice(5, 7));
  const monthSpan = (endYear - startYear) * 12 + (endMonth - startMonth) + 1;

  if (monthSpan <= 36) {
    for (let i = 0; i < monthSpan; i += 1) {
      const d = new Date(Date.UTC(startYear, startMonth - 1 + i, 1));
      const monthKey = `${String(d.getUTCFullYear()).padStart(4, "0")}-${String(
        d.getUTCMonth() + 1,
      ).padStart(2, "0")}-01`;
      const entry = buckets.get(monthKey) ?? { spentCents: 0, count: 0 };
      points.push({
        key: monthKey,
        label: formatMonthShort(monthKey),
        fullLabel: formatMonthYear(monthKey),
        spentCents: entry.spentCents,
        count: entry.count,
      });
    }
    return points;
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, entry]) => ({
      key: monthKey,
      label: formatMonthShort(monthKey),
      fullLabel: formatMonthYear(monthKey),
      spentCents: entry.spentCents,
      count: entry.count,
    }));
}

export function buildFoodCategoryBreakdown(
  rangeItems: readonly FoodExpenseItem[],
): FoodCategoryBreakdownItem[] {
  let totalCents = 0;
  const map = new Map<
    FoodCategory | "unspecified",
    { spentCents: number; count: number }
  >();

  for (const item of rangeItems) {
    totalCents += item.amountCents;
    const key = item.foodCategory ?? "unspecified";
    const entry = map.get(key) ?? { spentCents: 0, count: 0 };
    entry.spentCents += item.amountCents;
    entry.count += 1;
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([key, entry]) => ({
      key,
      label:
        key === "unspecified"
          ? "Details not added"
          : FOOD_CATEGORY_LABELS[key],
      color: FOOD_CATEGORY_COLORS[key],
      spentCents: entry.spentCents,
      count: entry.count,
      percentage:
        totalCents > 0 ? roundOneDecimal((entry.spentCents / totalCents) * 100) : 0,
    }))
    .sort((a, b) => b.spentCents - a.spentCents || a.label.localeCompare(b.label));
}

export function buildMealBreakdown(
  rangeItems: readonly FoodExpenseItem[],
): MealBreakdownItem[] {
  let totalCents = 0;
  const map = new Map<
    MealType | "unspecified",
    { spentCents: number; count: number }
  >();

  for (const item of rangeItems) {
    totalCents += item.amountCents;
    const key = item.mealType ?? "unspecified";
    const entry = map.get(key) ?? { spentCents: 0, count: 0 };
    entry.spentCents += item.amountCents;
    entry.count += 1;
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([key, entry]) => ({
      key,
      label:
        key === "unspecified" ? "Unspecified" : MEAL_TYPE_LABELS[key],
      spentCents: entry.spentCents,
      count: entry.count,
      averageCents: entry.count > 0 ? Math.round(entry.spentCents / entry.count) : 0,
      percentage:
        totalCents > 0 ? roundOneDecimal((entry.spentCents / totalCents) * 100) : 0,
    }))
    .sort((a, b) => b.spentCents - a.spentCents || a.label.localeCompare(b.label));
}

export function filterAndSortFoodHistory(
  rangeItems: readonly FoodExpenseItem[],
  filters: FoodFilterState,
): {
  items: FoodExpenseItem[];
  total: number;
  page: number;
  totalPages: number;
} {
  const searchLower = filters.search.trim().toLowerCase();

  const filtered = rangeItems.filter((item) => {
    if (filters.foodCategory !== "all" && item.foodCategory !== filters.foodCategory) {
      return false;
    }
    if (filters.mealType !== "all" && item.mealType !== filters.mealType) {
      return false;
    }
    if (
      filters.paymentMethodId !== "all" &&
      item.paymentMethodId !== filters.paymentMethodId
    ) {
      return false;
    }
    if (
      filters.spendingType !== "all" &&
      item.spendingType !== filters.spendingType
    ) {
      return false;
    }
    if (searchLower) {
      const haystack = [
        item.restaurantName ?? "",
        item.merchantName ?? "",
        item.description ?? "",
        item.foodItem ?? "",
        item.foodNotes ?? "",
        item.txNotes ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchLower)) {
        return false;
      }
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (filters.sort) {
      case "date_asc":
        return a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.createdAt.localeCompare(b.createdAt);
      case "amount_desc":
        return b.amountCents !== a.amountCents
          ? b.amountCents - a.amountCents
          : b.date.localeCompare(a.date);
      case "amount_asc":
        return a.amountCents !== b.amountCents
          ? a.amountCents - b.amountCents
          : b.date.localeCompare(a.date);
      case "date_desc":
      default:
        return b.date !== a.date
          ? b.date.localeCompare(a.date)
          : b.createdAt.localeCompare(a.createdAt);
    }
  });

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / FOOD_HISTORY_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, filters.page), totalPages);
  const start = (safePage - 1) * FOOD_HISTORY_PAGE_SIZE;

  return {
    items: sorted.slice(start, start + FOOD_HISTORY_PAGE_SIZE),
    total,
    page: safePage,
    totalPages,
  };
}

export function buildPeriodLabel(
  filters: FoodFilterState,
  resolvedRange: FoodDateRange,
): string {
  const baseLabel = FOOD_DATE_PRESET_LABELS[filters.preset];
  if (resolvedRange.startDate === resolvedRange.endDate) {
    return `${baseLabel} (${formatFullDayLabel(resolvedRange.startDate)})`;
  }
  return `${baseLabel} (${formatFullDayLabel(
    resolvedRange.startDate,
  )} – ${formatFullDayLabel(resolvedRange.endDate)})`;
}

export function assembleFoodReport(params: {
  today: string;
  timezone: string;
  filters: FoodFilterState;
  resolvedRange: FoodDateRange;
  allFoodItems: FoodExpenseItem[];
  budgetOverview: FoodPageData["budgetOverview"];
  foodCategories: FoodCategoryRecord[];
  paymentMethods: PaymentMethodOption[];
  defaultCategoryId: string;
  groceriesCategoryId: string | null;
}): FoodPageData {
  const {
    today,
    timezone,
    filters,
    resolvedRange,
    allFoodItems,
    budgetOverview,
    foodCategories,
    paymentMethods,
    defaultCategoryId,
    groceriesCategoryId,
  } = params;

  const rangeItems = allFoodItems.filter((item) =>
    isDateInInclusiveRange(
      item.date,
      resolvedRange.startDate,
      resolvedRange.endDate,
    ),
  );

  const summary = buildFoodSummaryMetrics(
    allFoodItems,
    rangeItems,
    today,
    resolvedRange,
  );
  const dailySeries = buildDailyFoodSeries(rangeItems, resolvedRange);
  const weeklySeries = buildWeeklyFoodSeries(rangeItems, resolvedRange);
  const monthlySeries = buildMonthlyFoodSeries(rangeItems, resolvedRange);
  const categoryBreakdown = buildFoodCategoryBreakdown(rangeItems);
  const mealBreakdown = buildMealBreakdown(rangeItems);

  const prevMonthRange = getPreviousMonthRangeIso(today);
  const prevMonthItems = allFoodItems.filter((item) =>
    isDateInInclusiveRange(
      item.date,
      prevMonthRange.startDate,
      prevMonthRange.endDate,
    ),
  );

  const insights = buildFoodInsights({
    rangeItems,
    summary,
    categoryBreakdown,
    mealBreakdown,
    previousMonthItems: prevMonthItems,
    currentMonthSpentCents: summary.monthSpentCents,
    periodLabel: buildPeriodLabel(filters, resolvedRange),
  });

  const historyPage = filterAndSortFoodHistory(rangeItems, filters);

  return {
    today,
    timezone,
    resolvedRange,
    periodLabel: buildPeriodLabel(filters, resolvedRange),
    filters,
    summary,
    dailySeries,
    weeklySeries,
    monthlySeries,
    categoryBreakdown,
    mealBreakdown,
    insights,
    budgetOverview,
    history: {
      items: historyPage.items,
      total: historyPage.total,
      page: historyPage.page,
      pageSize: FOOD_HISTORY_PAGE_SIZE,
      totalPages: historyPage.totalPages,
    },
    foodCategories,
    paymentMethods,
    defaultCategoryId,
    groceriesCategoryId,
  };
}
