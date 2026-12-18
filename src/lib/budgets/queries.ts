import { createClient } from "@/lib/supabase/server";
import {
  buildBudgetAnalytics,
  buildHighestSpendingCategory,
  calculateBudgetItem,
  mapBudgetCategoryOptions,
  summarizeBudgetItems,
  type BudgetCategoryLookup,
  type BudgetDbRow,
} from "@/lib/budgets/calculations";
import {
  DEFAULT_TIMEZONE,
  getMonthRange,
  getRecentWeekRanges,
  getTodayInTimeZone,
  isValidIsoDateString,
} from "@/lib/budgets/dates";
import type {
  BudgetCategoryOption,
  BudgetsPageData,
  DashboardBudgetSnapshot,
  ExpenseTransactionRow,
} from "@/lib/budgets/types";
import type { DataResult } from "@/lib/transactions/types";

const BUDGET_COLUMNS =
  "id, category_id, budget_amount, period, start_date, end_date, created_at";
const CATEGORY_COLUMNS = "id, name, icon, color";
const EXPENSE_COLUMNS =
  "id, amount, transaction_type, category_id, transaction_date";
const EXPENSE_PAGE_SIZE = 1000;

export const BUDGETS_LOAD_ERROR =
  "We couldn't load your budgets right now. Please try again.";
export const DASHBOARD_BUDGET_LOAD_ERROR =
  "We couldn't load your budget summary right now. Please try again.";

type CategoryQueryRow = {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
};

function buildCategoryLookup(
  rows: readonly CategoryQueryRow[],
): BudgetCategoryLookup {
  return new Map(
    rows.map((row) => [row.id, { name: row.name, icon: row.icon }]),
  );
}

function getAnalyticsWindow(today: string): {
  startDate: string;
  endDate: string;
} {
  const monthRange = getMonthRange(today);
  const weeks = getRecentWeekRanges(today, 8);
  const firstWeekStart = weeks[0]?.startDate ?? monthRange.startDate;
  const lastWeekEnd = weeks[weeks.length - 1]?.endDate ?? monthRange.endDate;

  return {
    startDate:
      firstWeekStart < monthRange.startDate
        ? firstWeekStart
        : monthRange.startDate,
    endDate:
      lastWeekEnd > monthRange.endDate ? lastWeekEnd : monthRange.endDate,
  };
}

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function fetchExpenseTransactionsInRange(
  supabase: SupabaseServerClient,
  userId: string,
  startDate: string,
  endDate: string,
): Promise<
  | { ok: true; rows: ExpenseTransactionRow[] }
  | { ok: false; code?: string }
> {
  const rows: ExpenseTransactionRow[] = [];
  let from = 0;

  while (true) {
    const to = from + EXPENSE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("transactions")
      .select(EXPENSE_COLUMNS)
      .eq("user_id", userId)
      .eq("transaction_type", "expense")
      .gte("transaction_date", startDate)
      .lte("transaction_date", endDate)
      .order("transaction_date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (error) {
      return { ok: false, code: error.code };
    }

    const batch = (data ?? []) as ExpenseTransactionRow[];
    rows.push(...batch);

    if (batch.length < EXPENSE_PAGE_SIZE) {
      return { ok: true, rows };
    }

    from += EXPENSE_PAGE_SIZE;
  }
}

function extendRangeWithBudgetRows(
  startDate: string,
  endDate: string,
  rows: readonly BudgetDbRow[],
): { startDate: string; endDate: string; rowCount: number } {
  let minDate = startDate;
  let maxDate = endDate;
  let rowCount = 0;

  for (const row of rows) {
    if (
      !isValidIsoDateString(row.start_date) ||
      !isValidIsoDateString(row.end_date) ||
      row.end_date < row.start_date
    ) {
      continue;
    }

    rowCount += 1;

    if (row.start_date < minDate) {
      minDate = row.start_date;
    }

    if (row.end_date > maxDate) {
      maxDate = row.end_date;
    }
  }

  return { startDate: minDate, endDate: maxDate, rowCount };
}

/**
 * Loads every budget for the verified user together with the expense
 * transactions needed to derive progress/history/analytics. All queries are
 * scoped by `user_id` in addition to RLS, and derived totals are never stored.
 */
export async function getBudgetsPageData(
  userId: string,
  timeZone?: string | null,
): Promise<DataResult<BudgetsPageData>> {
  const today = getTodayInTimeZone(timeZone);
  const displayTimeZone = timeZone?.trim() || DEFAULT_TIMEZONE;

  try {
    const supabase = await createClient();

    const [budgetsResult, categoriesResult] = await Promise.all([
      supabase
        .from("budgets")
        .select(BUDGET_COLUMNS)
        .eq("user_id", userId)
        .order("end_date", { ascending: false })
        .order("start_date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false }),
      supabase
        .from("categories")
        .select(CATEGORY_COLUMNS)
        .eq("user_id", userId)
        .eq("transaction_type", "expense")
        .order("name", { ascending: true }),
    ]);

    if (budgetsResult.error || categoriesResult.error) {
      console.error("[budgets] reference load failed", {
        budgetsCode: budgetsResult.error?.code,
        categoriesCode: categoriesResult.error?.code,
      });
      return { ok: false, error: BUDGETS_LOAD_ERROR };
    }

    const budgetRows = (budgetsResult.data ?? []) as BudgetDbRow[];
    const categoryRows = (categoriesResult.data ?? []) as CategoryQueryRow[];
    const categoryMap = buildCategoryLookup(categoryRows);
    const categories: BudgetCategoryOption[] =
      mapBudgetCategoryOptions(categoryRows);

    const analyticsWindow = getAnalyticsWindow(today);
    const queryRange = extendRangeWithBudgetRows(
      analyticsWindow.startDate,
      analyticsWindow.endDate,
      budgetRows,
    );

    const transactionsResult = await fetchExpenseTransactionsInRange(
      supabase,
      userId,
      queryRange.startDate,
      queryRange.endDate,
    );

    if (!transactionsResult.ok) {
      console.error("[budgets] transactions load failed", {
        code: transactionsResult.code,
      });
      return { ok: false, error: BUDGETS_LOAD_ERROR };
    }

    const transactions = transactionsResult.rows;

    const items = budgetRows.map((row) =>
      calculateBudgetItem(row, categoryMap, transactions, today),
    );

    const monthly = summarizeBudgetItems(items, "monthly");
    const weekly = summarizeBudgetItems(items, "weekly");

    return {
      ok: true,
      data: {
        today,
        timezone: displayTimeZone,
        items,
        categories,
        summaries: {
          primary: monthly ?? weekly,
          monthly,
          weekly,
        },
        analytics: buildBudgetAnalytics(
          items,
          transactions,
          categoryMap,
          today,
        ),
      },
    };
  } catch {
    return { ok: false, error: BUDGETS_LOAD_ERROR };
  }
}

/**
 * Compact live budget snapshot for the dashboard card. Only budgets active on
 * the user's local today are considered; current-month category spending is
 * derived from expense transactions for the highest-spending category.
 */
export async function getDashboardBudgetSnapshot(
  userId: string,
  timeZone?: string | null,
): Promise<DataResult<DashboardBudgetSnapshot>> {
  const today = getTodayInTimeZone(timeZone);

  try {
    const supabase = await createClient();

    const [budgetsResult, categoriesResult] = await Promise.all([
      supabase
        .from("budgets")
        .select(BUDGET_COLUMNS)
        .eq("user_id", userId),
      supabase
        .from("categories")
        .select(CATEGORY_COLUMNS)
        .eq("user_id", userId)
        .eq("transaction_type", "expense"),
    ]);

    if (budgetsResult.error || categoriesResult.error) {
      console.error("[budgets] dashboard load failed", {
        budgetsCode: budgetsResult.error?.code,
        categoriesCode: categoriesResult.error?.code,
      });
      return { ok: false, error: DASHBOARD_BUDGET_LOAD_ERROR };
    }

    const budgetRows = (budgetsResult.data ?? []) as BudgetDbRow[];
    const categoryRows = (categoriesResult.data ?? []) as CategoryQueryRow[];
    const categoryMap = buildCategoryLookup(categoryRows);

    const activeRows = budgetRows.filter(
      (row) =>
        isValidIsoDateString(row.start_date) &&
        isValidIsoDateString(row.end_date) &&
        row.end_date >= row.start_date &&
        row.start_date <= today &&
        today <= row.end_date,
    );

    if (activeRows.length === 0) {
      return {
        ok: true,
        data: {
          summary: null,
          summaryPeriod: null,
          highestSpendingCategory: null,
        },
      };
    }

    const monthRange = getMonthRange(today);
    const queryRange = extendRangeWithBudgetRows(
      monthRange.startDate,
      monthRange.endDate,
      activeRows,
    );

    const transactionsResult = await fetchExpenseTransactionsInRange(
      supabase,
      userId,
      queryRange.startDate,
      queryRange.endDate,
    );

    if (!transactionsResult.ok) {
      console.error("[budgets] dashboard transactions failed", {
        code: transactionsResult.code,
      });
      return { ok: false, error: DASHBOARD_BUDGET_LOAD_ERROR };
    }

    const transactions = transactionsResult.rows;

    const items = activeRows.map((row) =>
      calculateBudgetItem(row, categoryMap, transactions, today),
    );
    const monthly = summarizeBudgetItems(items, "monthly");
    const weekly = summarizeBudgetItems(items, "weekly");
    const summary = monthly ?? weekly;

    return {
      ok: true,
      data: {
        summary,
        summaryPeriod: monthly ? "monthly" : weekly ? "weekly" : null,
        highestSpendingCategory: buildHighestSpendingCategory(
          transactions,
          monthRange.startDate,
          monthRange.endDate,
          categoryMap,
        ),
      },
    };
  } catch {
    return { ok: false, error: DASHBOARD_BUDGET_LOAD_ERROR };
  }
}
