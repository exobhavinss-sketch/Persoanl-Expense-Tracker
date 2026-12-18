import { formatAmountForInput, toCents } from "@/lib/transactions/format";
import {
  formatDayMonth,
  formatMonthShort,
  getBudgetLifecycle,
  getMonthRange,
  getRecentWeekRanges,
  isDateInInclusiveRange,
  isValidIsoDateString,
} from "./dates";
import {
  BUDGET_PERIOD_LABELS,
  formatBudgetDateRange,
  getBudgetDisplayName,
  getBudgetShortLabel,
} from "./format";
import type {
  BudgetAnalytics,
  BudgetCategoryOption,
  BudgetComparisonDatum,
  BudgetItem,
  BudgetPeriod,
  BudgetStatus,
  BudgetSummary,
  BudgetSummaryBasis,
  CategorySpendingDatum,
  ExpenseTransactionRow,
  MonthlyUtilizationDatum,
  OverspendingSummary,
  WeeklySpendingDatum,
} from "./types";

export type BudgetDbRow = Readonly<{
  id: string;
  category_id: string | null;
  budget_amount: string | number;
  period: string;
  start_date: string;
  end_date: string;
  created_at?: string | null;
}>;

export type BudgetCategoryLookup = ReadonlyMap<
  string,
  Readonly<{ name: string; icon: string | null }>
>;

const WEEKLY_TREND_WEEKS = 8;
const MONTHLY_UTILIZATION_LIMIT = 6;
const COMPARISON_LIMIT = 8;
const CATEGORY_COMPARISON_TOP = 7;

function toBudgetPeriod(value: string): BudgetPeriod {
  return value === "weekly" ? "weekly" : "monthly";
}

/**
 * Truncates to one decimal place (with a tiny epsilon for binary float noise)
 * so a displayed `99.9%` can never hide a strict 100% threshold and vice versa.
 */
export function roundBudgetPercent(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }

  return Math.floor((value + 1e-9) * 10) / 10;
}

/**
 * Status bands: 0–49% Normal, 50–79% Moderate, 80–99% Approaching limit,
 * ≥100% Exceeded. Uses the one-decimal displayed percentage so the label and
 * warning always agree with the number the user sees.
 */
export function getBudgetStatusForPercent(percentUsed: number): BudgetStatus {
  if (percentUsed >= 100) {
    return "exceeded";
  }

  if (percentUsed >= 80) {
    return "approaching";
  }

  if (percentUsed >= 50) {
    return "moderate";
  }

  return "normal";
}

function calculatePercentUsed(
  spentCents: number,
  allocatedCents: number,
): number {
  const raw =
    allocatedCents > 0
      ? (spentCents / allocatedCents) * 100
      : spentCents > 0
        ? 100
        : 0;
  return roundBudgetPercent(raw);
}

function isQualifyingExpense(row: ExpenseTransactionRow): boolean {
  return (
    row.transaction_type === "expense" &&
    isValidIsoDateString(row.transaction_date) &&
    toCents(row.amount) > 0
  );
}

export function sumExpenseCentsInRange(
  transactions: readonly ExpenseTransactionRow[],
  startDate: string,
  endDate: string,
  categoryId: string | null = null,
): { cents: number; count: number } {
  if (
    !isValidIsoDateString(startDate) ||
    !isValidIsoDateString(endDate) ||
    endDate < startDate
  ) {
    return { cents: 0, count: 0 };
  }

  let cents = 0;
  let count = 0;

  for (const transaction of transactions) {
    if (!isQualifyingExpense(transaction)) {
      continue;
    }

    if (
      !isDateInInclusiveRange(
        transaction.transaction_date,
        startDate,
        endDate,
      )
    ) {
      continue;
    }

    if (categoryId !== null && transaction.category_id !== categoryId) {
      continue;
    }

    cents += toCents(transaction.amount);
    count += 1;
  }

  return { cents, count };
}

export function calculateBudgetItem(
  row: BudgetDbRow,
  categoryMap: BudgetCategoryLookup,
  transactions: readonly ExpenseTransactionRow[],
  today: string,
): BudgetItem {
  const categoryId = row.category_id;
  const category = categoryId ? categoryMap.get(categoryId) : undefined;
  const allocatedCents = Math.max(0, toCents(row.budget_amount));
  const period = toBudgetPeriod(row.period);
  const startDate = row.start_date;
  const endDate = row.end_date;

  const { cents: spentCents, count: transactionCount } =
    sumExpenseCentsInRange(transactions, startDate, endDate, categoryId);

  const remainingCents = allocatedCents - spentCents;
  const percentUsed = calculatePercentUsed(spentCents, allocatedCents);
  const status = getBudgetStatusForPercent(percentUsed);
  const exceededCents = Math.max(0, spentCents - allocatedCents);
  const categoryName = categoryId
    ? (category?.name ?? "Unknown category")
    : "Overall";

  return {
    id: row.id,
    categoryId,
    categoryName,
    categoryIcon: category?.icon ?? null,
    period,
    startDate,
    endDate,
    allocatedCents,
    allocatedInput: formatAmountForInput(row.budget_amount),
    spentCents,
    remainingCents,
    percentUsed,
    status,
    lifecycle: getBudgetLifecycle(startDate, endDate, today),
    exceededCents,
    transactionCount,
    createdAt: row.created_at ?? "",
    label: getBudgetShortLabel(categoryId, categoryName),
  };
}

function isMoreRecentBudget(
  candidate: BudgetItem,
  existing: BudgetItem,
): boolean {
  if (candidate.startDate !== existing.startDate) {
    return candidate.startDate > existing.startDate;
  }

  if (candidate.createdAt !== existing.createdAt) {
    return candidate.createdAt > existing.createdAt;
  }

  return candidate.id > existing.id;
}

/**
 * Current snapshot for a period, without double counting: an active overall
 * budget takes precedence (category budgets are sub-limits of it); otherwise
 * active category budgets are summed once per category using the latest start
 * date. Weekly and monthly budgets are never mixed into one total.
 */
export function summarizeBudgetItems(
  items: readonly BudgetItem[],
  period: BudgetPeriod,
): BudgetSummary | null {
  const activeItems = items.filter(
    (item) => item.period === period && item.lifecycle === "active",
  );

  const overall = activeItems
    .filter((item) => item.categoryId === null)
    .sort((left, right) =>
      isMoreRecentBudget(left, right)
        ? -1
        : isMoreRecentBudget(right, left)
          ? 1
          : 0,
    )[0];

  let selected: BudgetItem[];
  let basis: BudgetSummaryBasis;

  if (overall) {
    selected = [overall];
    basis = "overall";
  } else {
    const byCategory = new Map<string, BudgetItem>();

    for (const item of activeItems) {
      if (item.categoryId === null) {
        continue;
      }

      const existing = byCategory.get(item.categoryId);

      if (!existing || isMoreRecentBudget(item, existing)) {
        byCategory.set(item.categoryId, item);
      }
    }

    selected = [...byCategory.values()];
    basis = "categories";
  }

  if (selected.length === 0) {
    return null;
  }

  const totalAllocatedCents = selected.reduce(
    (sum, item) => sum + item.allocatedCents,
    0,
  );
  const totalSpentCents = selected.reduce(
    (sum, item) => sum + item.spentCents,
    0,
  );
  const remainingCents = totalAllocatedCents - totalSpentCents;
  const percentUsed = calculatePercentUsed(
    totalSpentCents,
    totalAllocatedCents,
  );

  return {
    period,
    label: period === "weekly" ? "This week" : "This month",
    basis,
    budgetCount: selected.length,
    totalAllocatedCents,
    totalSpentCents,
    remainingCents,
    percentUsed,
    status: getBudgetStatusForPercent(percentUsed),
  };
}

function getCategoryName(
  categoryId: string | null,
  categoryMap: BudgetCategoryLookup,
): string {
  if (categoryId === null) {
    return "Uncategorized";
  }

  return categoryMap.get(categoryId)?.name ?? "Unknown category";
}

function aggregateCategorySpending(
  transactions: readonly ExpenseTransactionRow[],
  startDate: string,
  endDate: string,
  categoryMap: BudgetCategoryLookup,
): CategorySpendingDatum[] {
  const totals = new Map<string, number>();

  if (
    !isValidIsoDateString(startDate) ||
    !isValidIsoDateString(endDate) ||
    endDate < startDate
  ) {
    return [];
  }

  for (const transaction of transactions) {
    if (!isQualifyingExpense(transaction)) {
      continue;
    }

    if (
      !isDateInInclusiveRange(
        transaction.transaction_date,
        startDate,
        endDate,
      )
    ) {
      continue;
    }

    const key = transaction.category_id ?? "__uncategorized__";
    totals.set(key, (totals.get(key) ?? 0) + toCents(transaction.amount));
  }

  return [...totals.entries()]
    .map(([key, spentCents]) => ({
      name:
        key === "__uncategorized__"
          ? "Uncategorized"
          : getCategoryName(key, categoryMap),
      spentCents,
    }))
    .filter((entry) => entry.spentCents > 0)
    .sort(
      (left, right) =>
        right.spentCents - left.spentCents ||
        left.name.localeCompare(right.name),
    );
}

export function buildHighestSpendingCategory(
  transactions: readonly ExpenseTransactionRow[],
  startDate: string,
  endDate: string,
  categoryMap: BudgetCategoryLookup,
): Readonly<{ name: string; spentCents: number }> | null {
  const totals = aggregateCategorySpending(
    transactions,
    startDate,
    endDate,
    categoryMap,
  );
  const top = totals[0];

  return top ? { name: top.name, spentCents: top.spentCents } : null;
}

const LIFECYCLE_ORDER: Record<BudgetItem["lifecycle"], number> = {
  active: 0,
  upcoming: 1,
  ended: 2,
};

function compareFeaturedBudgets(left: BudgetItem, right: BudgetItem): number {
  const lifecycleDiff =
    LIFECYCLE_ORDER[left.lifecycle] - LIFECYCLE_ORDER[right.lifecycle];

  if (lifecycleDiff !== 0) {
    return lifecycleDiff;
  }

  if (left.endDate !== right.endDate) {
    return left.endDate > right.endDate ? -1 : 1;
  }

  if (left.startDate !== right.startDate) {
    return left.startDate > right.startDate ? -1 : 1;
  }

  if (left.createdAt !== right.createdAt) {
    return left.createdAt > right.createdAt ? -1 : 1;
  }

  return left.id > right.id ? -1 : left.id < right.id ? 1 : 0;
}

function makeUniqueLabel(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }

  let suffix = 2;

  while (used.has(`${base} (${suffix})`)) {
    suffix += 1;
  }

  const unique = `${base} (${suffix})`;
  used.add(unique);
  return unique;
}

function buildBudgetComparison(
  items: readonly BudgetItem[],
): BudgetComparisonDatum[] {
  const featured = [...items]
    .sort(compareFeaturedBudgets)
    .slice(0, COMPARISON_LIMIT);

  if (featured.length === 0) {
    return [];
  }

  const baseCounts = new Map<string, number>();

  for (const item of featured) {
    baseCounts.set(item.label, (baseCounts.get(item.label) ?? 0) + 1);
  }

  const usedLabels = new Set<string>();

  return featured.map((item) => {
    const hasDuplicateBase = (baseCounts.get(item.label) ?? 0) > 1;
    const base = hasDuplicateBase
      ? `${item.label} (${BUDGET_PERIOD_LABELS[item.period].slice(0, 1)})`
      : item.label;

    return {
      name: makeUniqueLabel(base, usedLabels),
      fullName: `${getBudgetDisplayName(item)} · ${formatBudgetDateRange(item.startDate, item.endDate)}`,
      allocatedCents: item.allocatedCents,
      spentCents: item.spentCents,
    };
  });
}

function buildWeeklyTrend(
  transactions: readonly ExpenseTransactionRow[],
  today: string,
): WeeklySpendingDatum[] {
  return getRecentWeekRanges(today, WEEKLY_TREND_WEEKS).map(
    ({ startDate, endDate }) => ({
      weekStart: startDate,
      label: formatDayMonth(startDate),
      spentCents: sumExpenseCentsInRange(transactions, startDate, endDate).cents,
    }),
  );
}

function buildMonthlyUtilization(
  items: readonly BudgetItem[],
): MonthlyUtilizationDatum[] {
  const monthly = items
    .filter((item) => item.period === "monthly")
    .sort((left, right) => {
      if (left.startDate !== right.startDate) {
        return left.startDate > right.startDate ? -1 : 1;
      }

      if (left.createdAt !== right.createdAt) {
        return left.createdAt > right.createdAt ? -1 : 1;
      }

      return left.id > right.id ? -1 : left.id < right.id ? 1 : 0;
    })
    .slice(0, MONTHLY_UTILIZATION_LIMIT)
    .reverse();

  const usedLabels = new Set<string>();

  return monthly.map((item) => {
    const monthLabel = formatMonthShort(item.startDate);
    const base = item.categoryId ? `${monthLabel} · ${item.label}` : monthLabel;

    return {
      label: makeUniqueLabel(base, usedLabels),
      fullName: `${getBudgetDisplayName(item)} · ${formatBudgetDateRange(item.startDate, item.endDate)}`,
      percentUsed: item.percentUsed,
      allocatedCents: item.allocatedCents,
      spentCents: item.spentCents,
      status: item.status,
    };
  });
}

function buildOverspendingSummary(
  items: readonly BudgetItem[],
): OverspendingSummary {
  const overspent = items
    .filter(
      (item) => item.lifecycle === "active" && item.exceededCents > 0,
    )
    .sort((left, right) => {
      if (left.exceededCents !== right.exceededCents) {
        return right.exceededCents - left.exceededCents;
      }

      return left.label.localeCompare(right.label);
    });

  return {
    count: overspent.length,
    totalExceededCents: overspent.reduce(
      (sum, item) => sum + item.exceededCents,
      0,
    ),
    items: overspent,
  };
}

export function buildBudgetAnalytics(
  items: readonly BudgetItem[],
  transactions: readonly ExpenseTransactionRow[],
  categoryMap: BudgetCategoryLookup,
  today: string,
): BudgetAnalytics {
  const month = getMonthRange(today);
  const categorySpending = aggregateCategorySpending(
    transactions,
    month.startDate,
    month.endDate,
    categoryMap,
  );

  let categoryComparison: CategorySpendingDatum[] = categorySpending;

  if (categorySpending.length > CATEGORY_COMPARISON_TOP) {
    const top = categorySpending.slice(0, CATEGORY_COMPARISON_TOP);
    const otherCents = categorySpending
      .slice(CATEGORY_COMPARISON_TOP)
      .reduce((sum, entry) => sum + entry.spentCents, 0);
    categoryComparison = [...top, { name: "Other", spentCents: otherCents }];
  }

  return {
    budgetComparison: buildBudgetComparison(items),
    categoryComparison,
    weeklyTrend: buildWeeklyTrend(transactions, today),
    monthlyUtilization: buildMonthlyUtilization(items),
    overspending: buildOverspendingSummary(items),
  };
}

export function mapBudgetCategoryOptions(
  rows: readonly {
    id: string;
    name: string;
    icon: string | null;
    color: string | null;
  }[],
): BudgetCategoryOption[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
  }));
}
