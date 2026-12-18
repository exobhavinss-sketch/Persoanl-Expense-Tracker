import { addDays, DEFAULT_TIMEZONE, formatMonthYear, getMonthRange, getWeekStart } from "@/lib/budgets/dates";
import { createClient } from "@/lib/supabase/server";
import { toCents } from "@/lib/transactions/format";
import type { DataResult } from "@/lib/transactions/types";
import { buildAnalyticsReport, roundOneDecimal } from "./calculations";
import {
  getAnalyticsAnchors,
  getDefaultGrainForPreset,
  getPreviousEquivalentRange,
  maxIsoDate,
  minIsoDate,
  resolvePresetRange,
} from "./dates";
import { loadIsolatedSyntheticFixture } from "./test-provider";
import type {
  AnalyticsCategoryRow,
  AnalyticsPaymentMethodRow,
  AnalyticsQueryState,
  AnalyticsReportData,
  AnalyticsTransactionRow,
  DashboardAnalyticsSnapshot,
} from "./types";

const TRANSACTION_COLUMNS =
  "id, amount, transaction_type, category_id, spending_type, payment_method_id, merchant_name, transaction_date";
const CATEGORY_COLUMNS = "id, name, transaction_type, icon, color";
const PAYMENT_METHOD_COLUMNS = "id, name, payment_type";
const TRANSACTION_PAGE_SIZE = 1000;

export const ANALYTICS_LOAD_ERROR =
  "We couldn't load your analytics right now. Please try again.";
export const DASHBOARD_ANALYTICS_LOAD_ERROR =
  "We couldn't load your monthly summary right now.";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function fetchTransactionsInRange(
  supabase: SupabaseServerClient,
  userId: string,
  startDate: string,
  endDate: string,
): Promise<
  | { ok: true; rows: AnalyticsTransactionRow[] }
  | { ok: false; code?: string }
> {
  const rows: AnalyticsTransactionRow[] = [];
  let from = 0;

  while (true) {
    const to = from + TRANSACTION_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .eq("user_id", userId)
      .gte("transaction_date", startDate)
      .lte("transaction_date", endDate)
      .order("transaction_date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (error) {
      return { ok: false, code: error.code };
    }

    const batch = (data ?? []) as AnalyticsTransactionRow[];
    rows.push(...batch);

    if (batch.length < TRANSACTION_PAGE_SIZE) {
      return { ok: true, rows };
    }

    from += TRANSACTION_PAGE_SIZE;
  }
}

async function fetchEarliestTransactionDate(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<
  | { ok: true; earliestDate: string | null }
  | { ok: false; code?: string }
> {
  const { data, error } = await supabase
    .from("transactions")
    .select("transaction_date")
    .eq("user_id", userId)
    .order("transaction_date", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { ok: false, code: error.code };
  }

  const row = data as { transaction_date?: string } | null;
  return { ok: true, earliestDate: row?.transaction_date ?? null };
}

/**
 * Loads the analytics reporting dataset in a single minimal-window transaction
 * query + reference lookup, avoiding repeated queries across charts and tables.
 */
export async function getAnalyticsPageData(
  userId: string,
  query: AnalyticsQueryState,
  timeZone?: string | null,
  options: { grainExplicit?: boolean } = {},
): Promise<DataResult<AnalyticsReportData>> {
  const anchors = getAnalyticsAnchors(timeZone);
  const displayTimeZone = timeZone?.trim() || DEFAULT_TIMEZONE;

  const syntheticFixture = loadIsolatedSyntheticFixture();

  if (syntheticFixture) {
    let earliestDate: string | null = null;
    for (const row of syntheticFixture.transactions) {
      if (!earliestDate || row.transaction_date < earliestDate) {
        earliestDate = row.transaction_date;
      }
    }

    const resolvedRange = resolvePresetRange(
      query.preset,
      anchors.today,
      query.from,
      query.to,
      earliestDate,
    );
    const previousRange = getPreviousEquivalentRange(
      query.preset,
      resolvedRange,
    );
    const effectiveGrain = options.grainExplicit
      ? query.grain
      : getDefaultGrainForPreset(query.preset, resolvedRange);

    return {
      ok: true,
      data: buildAnalyticsReport({
        today: anchors.today,
        timezone: displayTimeZone,
        preset: query.preset,
        grain: effectiveGrain,
        selectedCategoryKey: query.selectedCategoryKey,
        resolvedRange,
        previousRange,
        currentMonthRange: anchors.currentMonthRange,
        previousMonthRange: anchors.previousMonthRange,
        currentYearRange: anchors.currentYearRange,
        previousYearRange: anchors.previousYearRange,
        transactions: syntheticFixture.transactions,
        categories: syntheticFixture.categories,
        paymentMethods: syntheticFixture.paymentMethods,
      }),
    };
  }

  try {
    const supabase = await createClient();

    const [categoriesResult, paymentMethodsResult, earliestResult] =
      await Promise.all([
        supabase
          .from("categories")
          .select(CATEGORY_COLUMNS)
          .eq("user_id", userId)
          .order("name", { ascending: true }),
        supabase
          .from("payment_methods")
          .select(PAYMENT_METHOD_COLUMNS)
          .eq("user_id", userId)
          .order("name", { ascending: true }),
        query.preset === "all_time"
          ? fetchEarliestTransactionDate(supabase, userId)
          : Promise.resolve({ ok: true as const, earliestDate: null }),
      ]);

    if (
      categoriesResult.error ||
      paymentMethodsResult.error ||
      !earliestResult.ok
    ) {
      console.error("[analytics] reference load failed", {
        categoriesCode: categoriesResult.error?.code,
        paymentCode: paymentMethodsResult.error?.code,
        earliestCode: !earliestResult.ok ? earliestResult.code : undefined,
      });
      return { ok: false, error: ANALYTICS_LOAD_ERROR };
    }

    const resolvedRange = resolvePresetRange(
      query.preset,
      anchors.today,
      query.from,
      query.to,
      earliestResult.earliestDate,
    );
    const previousRange = getPreviousEquivalentRange(
      query.preset,
      resolvedRange,
    );
    const effectiveGrain = options.grainExplicit
      ? query.grain
      : getDefaultGrainForPreset(query.preset, resolvedRange);

    const lastWeekStart = addDays(getWeekStart(anchors.today), -7);

    let fetchStart = minIsoDate(
      resolvedRange.startDate,
      anchors.previousYearRange.startDate,
    );
    fetchStart = minIsoDate(fetchStart, anchors.previousMonthRange.startDate);
    fetchStart = minIsoDate(fetchStart, lastWeekStart);

    if (previousRange) {
      fetchStart = minIsoDate(fetchStart, previousRange.startDate);
    }

    let fetchEnd = maxIsoDate(
      resolvedRange.endDate,
      anchors.currentYearRange.endDate,
    );
    fetchEnd = maxIsoDate(fetchEnd, anchors.today);

    const transactionsResult = await fetchTransactionsInRange(
      supabase,
      userId,
      fetchStart,
      fetchEnd,
    );

    if (!transactionsResult.ok) {
      console.error("[analytics] transactions load failed", {
        code: transactionsResult.code,
      });
      return { ok: false, error: ANALYTICS_LOAD_ERROR };
    }

    const categories = (categoriesResult.data ?? []) as AnalyticsCategoryRow[];
    const paymentMethods = (paymentMethodsResult.data ??
      []) as AnalyticsPaymentMethodRow[];

    const data = buildAnalyticsReport({
      today: anchors.today,
      timezone: displayTimeZone,
      preset: query.preset,
      grain: effectiveGrain,
      selectedCategoryKey: query.selectedCategoryKey,
      resolvedRange,
      previousRange,
      currentMonthRange: anchors.currentMonthRange,
      previousMonthRange: anchors.previousMonthRange,
      currentYearRange: anchors.currentYearRange,
      previousYearRange: anchors.previousYearRange,
      transactions: transactionsResult.rows,
      categories,
      paymentMethods,
    });

    return { ok: true, data };
  } catch {
    return { ok: false, error: ANALYTICS_LOAD_ERROR };
  }
}

/**
 * Lightweight current-month snapshot for the Dashboard Analytics shortcut card,
 * reading the single row from `v_monthly_financial_summary` (`security_invoker`).
 */
export async function getDashboardAnalyticsSnapshot(
  userId: string,
  timeZone?: string | null,
): Promise<DataResult<DashboardAnalyticsSnapshot>> {
  const { today } = getAnalyticsAnchors(timeZone);
  const currentMonth = getMonthRange(today);

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("v_monthly_financial_summary")
      .select("total_income, total_expense, net_savings, expense_count")
      .eq("user_id", userId)
      .eq("month_start", currentMonth.startDate)
      .maybeSingle();

    if (error) {
      console.error("[analytics] dashboard summary failed", {
        code: error.code,
      });
      return { ok: false, error: DASHBOARD_ANALYTICS_LOAD_ERROR };
    }

    const row = data as {
      total_income?: string | number | null;
      total_expense?: string | number | null;
      net_savings?: string | number | null;
      expense_count?: number | string | null;
    } | null;

    const incomeCents = toCents(row?.total_income);
    const expenseCents = toCents(row?.total_expense);
    const netSavingsCents = incomeCents - expenseCents;
    const savingsRatePct =
      incomeCents > 0
        ? roundOneDecimal((netSavingsCents / incomeCents) * 100)
        : null;
    const expenseCount = Number(row?.expense_count ?? 0);

    return {
      ok: true,
      data: {
        monthLabel: formatMonthYear(currentMonth.startDate),
        incomeCents,
        expenseCents,
        netSavingsCents,
        savingsRatePct,
        expenseCount: Number.isFinite(expenseCount) ? expenseCount : 0,
      },
    };
  } catch {
    return { ok: false, error: DASHBOARD_ANALYTICS_LOAD_ERROR };
  }
}
