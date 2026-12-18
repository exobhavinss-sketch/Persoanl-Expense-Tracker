import {
  formatMonthShort,
  getMonthStart,
  isDateInInclusiveRange,
  isValidIsoDateString,
} from "@/lib/budgets/dates";
import { toCents, toSpendingType } from "@/lib/transactions/format";
import type { SpendingType } from "@/lib/transactions/types";
import {
  enumerateBucketsInRange,
  formatBucketLabel,
  formatReportingPeriodLabel,
  getBucketKeyForDate,
} from "./dates";
import { formatAnalyticsPercent } from "./format";
import type {
  AnalyticsCategoryRow,
  AnalyticsDateRange,
  AnalyticsGrain,
  AnalyticsPaymentMethodRow,
  AnalyticsPreset,
  AnalyticsReportData,
  AnalyticsTransactionRow,
  CategoryAnalyticsData,
  CategoryBreakdownItem,
  CategoryTransactionSample,
  ComparisonPolarity,
  FinancialOverviewData,
  MetricComparison,
  MonthlySummaryRow,
  NeedsWantsBucket,
  NeedsWantsData,
  NeedsWantsMonthlyDatum,
  NormalizedTransaction,
  PaymentMethodAnalyticsData,
  PaymentMethodBreakdownItem,
  PeriodComparisonBlock,
  PeriodTotals,
  SavingsAnalyticsData,
  SavingsRateComparison,
  TimeSeriesDatum,
} from "./types";
import { generateFinancialInsights } from "./insights";

const CATEGORY_FALLBACK_PALETTE = [
  "#0f9f6e",
  "#0b7c55",
  "#2563eb",
  "#d97706",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#64748b",
] as const;

export function roundOneDecimal(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.round(value * 10) / 10;
}

export function roundTwoDecimals(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.round(value * 100) / 100;
}

export function normalizeAnalyticsTransactions(
  rows: readonly AnalyticsTransactionRow[],
): NormalizedTransaction[] {
  const normalized: NormalizedTransaction[] = [];

  for (const row of rows) {
    if (!isValidIsoDateString(row.transaction_date)) {
      continue;
    }

    const amountCents = toCents(row.amount);

    if (amountCents <= 0) {
      continue;
    }

    if (row.transaction_type !== "income" && row.transaction_type !== "expense") {
      continue;
    }

    const type = row.transaction_type;
    const spendingType: SpendingType | null =
      type === "expense"
        ? (toSpendingType(row.spending_type) ?? "unclassified")
        : null;

    normalized.push({
      id: row.id,
      type,
      amountCents,
      categoryId: row.category_id,
      spendingType,
      paymentMethodId: row.payment_method_id,
      merchantName: row.merchant_name,
      date: row.transaction_date,
    });
  }

  return normalized;
}

export function filterTransactionsByRange(
  transactions: readonly NormalizedTransaction[],
  range: AnalyticsDateRange,
): NormalizedTransaction[] {
  return transactions.filter((txn) =>
    isDateInInclusiveRange(txn.date, range.startDate, range.endDate),
  );
}

export function computePeriodTotals(
  transactions: readonly NormalizedTransaction[],
): PeriodTotals {
  let incomeCents = 0;
  let expenseCents = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const txn of transactions) {
    if (txn.type === "income") {
      incomeCents += txn.amountCents;
      incomeCount += 1;
    } else {
      expenseCents += txn.amountCents;
      expenseCount += 1;
    }
  }

  const netSavingsCents = incomeCents - expenseCents;
  const savingsRatePct =
    incomeCents > 0
      ? roundOneDecimal((netSavingsCents / incomeCents) * 100)
      : null;

  return {
    incomeCents,
    expenseCents,
    netSavingsCents,
    savingsRatePct,
    incomeCount,
    expenseCount,
  };
}

export function buildMetricComparison(
  currentCents: number,
  previousCents: number,
  kind: "income" | "expense" | "savings",
): MetricComparison {
  const diffCents = currentCents - previousCents;
  const pctChange =
    previousCents !== 0
      ? roundOneDecimal((diffCents / Math.abs(previousCents)) * 100)
      : null;

  let polarity: ComparisonPolarity = "neutral";

  if (diffCents !== 0) {
    if (kind === "expense") {
      polarity = diffCents < 0 ? "positive" : "negative";
    } else {
      polarity = diffCents > 0 ? "positive" : "negative";
    }
  }

  return {
    currentCents,
    previousCents,
    diffCents,
    pctChange,
    polarity,
  };
}

export function buildSavingsRateComparison(
  currentPct: number | null,
  previousPct: number | null,
): SavingsRateComparison {
  if (currentPct === null || previousPct === null) {
    return {
      currentPct,
      previousPct,
      diffPoints: null,
      polarity: "neutral",
    };
  }

  const diffPoints = roundOneDecimal(currentPct - previousPct);
  const polarity: ComparisonPolarity =
    diffPoints > 0 ? "positive" : diffPoints < 0 ? "negative" : "neutral";

  return {
    currentPct,
    previousPct,
    diffPoints,
    polarity,
  };
}

export function buildFinancialOverview(
  current: PeriodTotals,
  previous: PeriodTotals | null,
  comparisonLabel: string | null,
): FinancialOverviewData {
  if (!previous) {
    return {
      current,
      previous: null,
      comparisonLabel: null,
      incomeDelta: null,
      expenseDelta: null,
      savingsDelta: null,
      savingsRateDelta: null,
    };
  }

  return {
    current,
    previous,
    comparisonLabel,
    incomeDelta: buildMetricComparison(
      current.incomeCents,
      previous.incomeCents,
      "income",
    ),
    expenseDelta: buildMetricComparison(
      current.expenseCents,
      previous.expenseCents,
      "expense",
    ),
    savingsDelta: buildMetricComparison(
      current.netSavingsCents,
      previous.netSavingsCents,
      "savings",
    ),
    savingsRateDelta: buildSavingsRateComparison(
      current.savingsRatePct,
      previous.savingsRatePct,
    ),
  };
}

export function buildTimeSeries(
  transactions: readonly NormalizedTransaction[],
  range: AnalyticsDateRange,
  grain: AnalyticsGrain,
): TimeSeriesDatum[] {
  const buckets = new Map<
    string,
    { incomeCents: number; expenseCents: number }
  >();

  for (const key of enumerateBucketsInRange(range, grain)) {
    buckets.set(key, { incomeCents: 0, expenseCents: 0 });
  }

  for (const txn of transactions) {
    const key = getBucketKeyForDate(txn.date, grain);
    const entry = buckets.get(key) ?? { incomeCents: 0, expenseCents: 0 };

    if (txn.type === "income") {
      entry.incomeCents += txn.amountCents;
    } else {
      entry.expenseCents += txn.amountCents;
    }

    buckets.set(key, entry);
  }

  return [...buckets.entries()]
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
    .map(([bucketKey, { incomeCents, expenseCents }]) => {
      const netSavingsCents = incomeCents - expenseCents;
      const savingsRatePct =
        incomeCents > 0
          ? roundOneDecimal((netSavingsCents / incomeCents) * 100)
          : null;

      return {
        bucketKey,
        label: formatBucketLabel(bucketKey, grain),
        incomeCents,
        expenseCents,
        netSavingsCents,
        savingsRatePct,
      };
    });
}

export function buildMonthlySummary(
  transactions: readonly NormalizedTransaction[],
  range: AnalyticsDateRange,
): MonthlySummaryRow[] {
  const buckets = new Map<
    string,
    {
      incomeCents: number;
      expenseCents: number;
      incomeCount: number;
      expenseCount: number;
    }
  >();

  for (const key of enumerateBucketsInRange(range, "monthly")) {
    buckets.set(key, {
      incomeCents: 0,
      expenseCents: 0,
      incomeCount: 0,
      expenseCount: 0,
    });
  }

  for (const txn of transactions) {
    const key = getMonthStart(txn.date);
    const entry = buckets.get(key) ?? {
      incomeCents: 0,
      expenseCents: 0,
      incomeCount: 0,
      expenseCount: 0,
    };

    if (txn.type === "income") {
      entry.incomeCents += txn.amountCents;
      entry.incomeCount += 1;
    } else {
      entry.expenseCents += txn.amountCents;
      entry.expenseCount += 1;
    }

    buckets.set(key, entry);
  }

  return [...buckets.entries()]
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
    .map(([monthKey, entry]) => {
      const netSavingsCents = entry.incomeCents - entry.expenseCents;
      const savingsRatePct =
        entry.incomeCents > 0
          ? roundOneDecimal((netSavingsCents / entry.incomeCents) * 100)
          : null;

      return {
        monthKey,
        label: formatMonthShort(monthKey),
        incomeCents: entry.incomeCents,
        expenseCents: entry.expenseCents,
        netSavingsCents,
        savingsRatePct,
        incomeCount: entry.incomeCount,
        expenseCount: entry.expenseCount,
      };
    });
}

export function buildCategoryAnalytics(
  transactions: readonly NormalizedTransaction[],
  categories: readonly AnalyticsCategoryRow[],
  paymentMethods: readonly AnalyticsPaymentMethodRow[],
): CategoryAnalyticsData {
  const expenseCategories = new Map<string, AnalyticsCategoryRow>();
  for (const cat of categories) {
    if (cat.transaction_type === "expense") {
      expenseCategories.set(cat.id, cat);
    }
  }

  const paymentMethodNameMap = new Map(
    paymentMethods.map((pm) => [pm.id, pm.name]),
  );

  type Acc = {
    categoryId: string | null;
    name: string;
    color: string | null;
    icon: string | null;
    spentCents: number;
    transactionCount: number;
    largestExpenseCents: number;
    needCents: number;
    wantCents: number;
    unclassifiedCents: number;
    samples: CategoryTransactionSample[];
  };

  const accMap = new Map<string, Acc>();
  let totalExpenseCents = 0;

  // Sort newest first so recentTransactions samples are newest first.
  const sortedExpenses = transactions
    .filter((txn) => txn.type === "expense")
    .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));

  for (const txn of sortedExpenses) {
    totalExpenseCents += txn.amountCents;

    const matchedCategory = txn.categoryId
      ? expenseCategories.get(txn.categoryId)
      : undefined;
    const key = matchedCategory ? matchedCategory.id : "__uncategorized__";

    const acc = accMap.get(key) ?? {
      categoryId: matchedCategory ? matchedCategory.id : null,
      name: matchedCategory ? matchedCategory.name : "Uncategorized",
      color: matchedCategory?.color ?? null,
      icon: matchedCategory?.icon ?? null,
      spentCents: 0,
      transactionCount: 0,
      largestExpenseCents: 0,
      needCents: 0,
      wantCents: 0,
      unclassifiedCents: 0,
      samples: [],
    };

    acc.spentCents += txn.amountCents;
    acc.transactionCount += 1;
    if (txn.amountCents > acc.largestExpenseCents) {
      acc.largestExpenseCents = txn.amountCents;
    }

    if (txn.spendingType === "need") {
      acc.needCents += txn.amountCents;
    } else if (txn.spendingType === "want") {
      acc.wantCents += txn.amountCents;
    } else {
      acc.unclassifiedCents += txn.amountCents;
    }

    if (acc.samples.length < 5) {
      const paymentName = txn.paymentMethodId
        ? (paymentMethodNameMap.get(txn.paymentMethodId) ?? "Unspecified")
        : "Unspecified";

      acc.samples.push({
        id: txn.id,
        title: txn.merchantName?.trim() || "Untitled expense",
        amountCents: txn.amountCents,
        date: txn.date,
        spendingType: txn.spendingType,
        paymentMethodName: paymentName,
      });
    }

    accMap.set(key, acc);
  }

  const items: CategoryBreakdownItem[] = [...accMap.entries()]
    .sort(
      ([, a], [, b]) =>
        b.spentCents - a.spentCents || a.name.localeCompare(b.name),
    )
    .map(([key, acc], index) => ({
      key,
      categoryId: acc.categoryId,
      name: acc.name,
      color:
        acc.color ??
        CATEGORY_FALLBACK_PALETTE[index % CATEGORY_FALLBACK_PALETTE.length],
      icon: acc.icon,
      spentCents: acc.spentCents,
      percentage:
        totalExpenseCents > 0
          ? roundOneDecimal((acc.spentCents / totalExpenseCents) * 100)
          : 0,
      transactionCount: acc.transactionCount,
      averageCents: Math.round(acc.spentCents / acc.transactionCount),
      largestExpenseCents: acc.largestExpenseCents,
      needCents: acc.needCents,
      wantCents: acc.wantCents,
      unclassifiedCents: acc.unclassifiedCents,
      recentTransactions: acc.samples,
    }));

  const highestCategory = items[0] ?? null;
  const lowestCategory = items.length >= 2 ? items[items.length - 1] : null;

  return {
    totalExpenseCents,
    items,
    highestCategory,
    lowestCategory,
  };
}

export function buildNeedsWantsAnalytics(
  transactions: readonly NormalizedTransaction[],
  range: AnalyticsDateRange,
): NeedsWantsData {
  let needCents = 0;
  let wantCents = 0;
  let unclassifiedCents = 0;
  let needCount = 0;
  let wantCount = 0;
  let unclassifiedCount = 0;

  const monthlyMap = new Map<
    string,
    { needCents: number; wantCents: number; unclassifiedCents: number }
  >();

  for (const monthKey of enumerateBucketsInRange(range, "monthly")) {
    monthlyMap.set(monthKey, {
      needCents: 0,
      wantCents: 0,
      unclassifiedCents: 0,
    });
  }

  for (const txn of transactions) {
    if (txn.type !== "expense") {
      continue;
    }

    const monthKey = getMonthStart(txn.date);
    const monthEntry = monthlyMap.get(monthKey) ?? {
      needCents: 0,
      wantCents: 0,
      unclassifiedCents: 0,
    };

    if (txn.spendingType === "need") {
      needCents += txn.amountCents;
      needCount += 1;
      monthEntry.needCents += txn.amountCents;
    } else if (txn.spendingType === "want") {
      wantCents += txn.amountCents;
      wantCount += 1;
      monthEntry.wantCents += txn.amountCents;
    } else {
      unclassifiedCents += txn.amountCents;
      unclassifiedCount += 1;
      monthEntry.unclassifiedCents += txn.amountCents;
    }

    monthlyMap.set(monthKey, monthEntry);
  }

  const totalExpenseCents = needCents + wantCents + unclassifiedCents;
  const toPct = (cents: number) =>
    totalExpenseCents > 0
      ? roundOneDecimal((cents / totalExpenseCents) * 100)
      : 0;

  const needPct = toPct(needCents);
  const wantPct = toPct(wantCents);
  const unclassifiedPct = toPct(unclassifiedCents);

  const buckets: NeedsWantsBucket[] = [
    {
      key: "need",
      label: "Needs",
      spentCents: needCents,
      percentage: needPct,
      transactionCount: needCount,
    },
    {
      key: "want",
      label: "Wants",
      spentCents: wantCents,
      percentage: wantPct,
      transactionCount: wantCount,
    },
    {
      key: "unclassified",
      label: "Unclassified",
      spentCents: unclassifiedCents,
      percentage: unclassifiedPct,
      transactionCount: unclassifiedCount,
    },
  ];

  const monthlySeries: NeedsWantsMonthlyDatum[] = [...monthlyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, entry]) => ({
      monthKey,
      label: formatMonthShort(monthKey),
      ...entry,
    }));

  return {
    totalExpenseCents,
    needCents,
    wantCents,
    unclassifiedCents,
    needPct,
    wantPct,
    unclassifiedPct,
    needsToWantsRatio:
      wantCents > 0 ? roundTwoDecimals(needCents / wantCents) : null,
    buckets,
    monthlySeries,
  };
}

export function buildSavingsAnalytics(
  totals: PeriodTotals,
  monthlySummary: readonly MonthlySummaryRow[],
): SavingsAnalyticsData {
  const activeMonths = monthlySummary.filter(
    (row) => row.incomeCount > 0 || row.expenseCount > 0,
  );

  let bestMonth: MonthlySummaryRow | null = null;
  let lowestMonth: MonthlySummaryRow | null = null;

  if (activeMonths.length >= 1) {
    const sortedBySavings = [...activeMonths].sort(
      (a, b) =>
        b.netSavingsCents - a.netSavingsCents ||
        b.monthKey.localeCompare(a.monthKey),
    );
    bestMonth = sortedBySavings[0];
    if (sortedBySavings.length >= 2) {
      lowestMonth = sortedBySavings[sortedBySavings.length - 1];
    }
  }

  return {
    totalIncomeCents: totals.incomeCents,
    totalExpenseCents: totals.expenseCents,
    netSavingsCents: totals.netSavingsCents,
    savingsRatePct: totals.savingsRatePct,
    monthlySeries: [...monthlySummary],
    bestMonth,
    lowestMonth,
  };
}

export function buildPaymentMethodAnalytics(
  transactions: readonly NormalizedTransaction[],
  paymentMethods: readonly AnalyticsPaymentMethodRow[],
): PaymentMethodAnalyticsData {
  const methodMap = new Map(paymentMethods.map((pm) => [pm.id, pm]));
  const accMap = new Map<
    string,
    {
      paymentMethodId: string | null;
      name: string;
      paymentType: string;
      spentCents: number;
      transactionCount: number;
    }
  >();

  let totalExpenseCents = 0;

  for (const txn of transactions) {
    if (txn.type !== "expense") {
      continue;
    }

    totalExpenseCents += txn.amountCents;

    const matched = txn.paymentMethodId
      ? methodMap.get(txn.paymentMethodId)
      : undefined;
    const key = matched ? matched.id : "__unspecified__";
    const entry = accMap.get(key) ?? {
      paymentMethodId: matched ? matched.id : null,
      name: matched ? matched.name : "Unspecified",
      paymentType: matched ? matched.payment_type : "other",
      spentCents: 0,
      transactionCount: 0,
    };

    entry.spentCents += txn.amountCents;
    entry.transactionCount += 1;
    accMap.set(key, entry);
  }

  const items: PaymentMethodBreakdownItem[] = [...accMap.entries()]
    .sort(
      ([, a], [, b]) =>
        b.spentCents - a.spentCents || a.name.localeCompare(b.name),
    )
    .map(([key, entry]) => ({
      key,
      paymentMethodId: entry.paymentMethodId,
      name: entry.name,
      paymentType: entry.paymentType,
      spentCents: entry.spentCents,
      percentage:
        totalExpenseCents > 0
          ? roundOneDecimal((entry.spentCents / totalExpenseCents) * 100)
          : 0,
      transactionCount: entry.transactionCount,
      averageCents: Math.round(entry.spentCents / entry.transactionCount),
    }));

  const highestSpendingMethod = items[0] ?? null;
  const mostUsedMethod =
    items.length > 0
      ? [...items].sort(
          (a, b) =>
            b.transactionCount - a.transactionCount ||
            b.spentCents - a.spentCents ||
            a.name.localeCompare(b.name),
        )[0]
      : null;

  return {
    totalExpenseCents,
    items,
    mostUsedMethod,
    highestSpendingMethod,
  };
}

export function buildComparisonBlock(
  id: PeriodComparisonBlock["id"],
  title: string,
  currentLabel: string,
  previousLabel: string,
  current: PeriodTotals,
  previous: PeriodTotals,
): PeriodComparisonBlock {
  return {
    id,
    title,
    currentLabel,
    previousLabel,
    current,
    previous,
    income: buildMetricComparison(
      current.incomeCents,
      previous.incomeCents,
      "income",
    ),
    expenses: buildMetricComparison(
      current.expenseCents,
      previous.expenseCents,
      "expense",
    ),
    savings: buildMetricComparison(
      current.netSavingsCents,
      previous.netSavingsCents,
      "savings",
    ),
    savingsRate: buildSavingsRateComparison(
      current.savingsRatePct,
      previous.savingsRatePct,
    ),
  };
}

export function buildAnalyticsReport(params: {
  today: string;
  timezone: string;
  preset: AnalyticsPreset;
  grain: AnalyticsGrain;
  selectedCategoryKey: string | null;
  resolvedRange: AnalyticsDateRange;
  previousRange: AnalyticsDateRange | null;
  currentMonthRange: AnalyticsDateRange;
  previousMonthRange: AnalyticsDateRange;
  currentYearRange: AnalyticsDateRange;
  previousYearRange: AnalyticsDateRange;
  transactions: readonly AnalyticsTransactionRow[];
  categories: readonly AnalyticsCategoryRow[];
  paymentMethods: readonly AnalyticsPaymentMethodRow[];
}): AnalyticsReportData {
  const normalized = normalizeAnalyticsTransactions(params.transactions);
  const selectedTxns = filterTransactionsByRange(
    normalized,
    params.resolvedRange,
  );
  const previousTxns = params.previousRange
    ? filterTransactionsByRange(normalized, params.previousRange)
    : [];

  const currentTotals = computePeriodTotals(selectedTxns);
  const previousTotals = params.previousRange
    ? computePeriodTotals(previousTxns)
    : null;

  const periodLabel = formatReportingPeriodLabel(
    params.preset,
    params.resolvedRange,
  );
  const comparisonLabel = params.previousRange
    ? `${formatReportingPeriodLabel("custom", params.previousRange)}`
    : null;

  const overview = buildFinancialOverview(
    currentTotals,
    previousTotals,
    comparisonLabel,
  );

  const timeSeries = buildTimeSeries(
    selectedTxns,
    params.resolvedRange,
    params.grain,
  );
  const monthlySummary = buildMonthlySummary(selectedTxns, params.resolvedRange);
  const categories = buildCategoryAnalytics(
    selectedTxns,
    params.categories,
    params.paymentMethods,
  );
  const needsWants = buildNeedsWantsAnalytics(
    selectedTxns,
    params.resolvedRange,
  );
  const savings = buildSavingsAnalytics(currentTotals, monthlySummary);
  const paymentMethods = buildPaymentMethodAnalytics(
    selectedTxns,
    params.paymentMethods,
  );

  const currentMonthTotals = computePeriodTotals(
    filterTransactionsByRange(normalized, params.currentMonthRange),
  );
  const previousMonthTotals = computePeriodTotals(
    filterTransactionsByRange(normalized, params.previousMonthRange),
  );
  const currentYearTotals = computePeriodTotals(
    filterTransactionsByRange(normalized, params.currentYearRange),
  );
  const previousYearTotals = computePeriodTotals(
    filterTransactionsByRange(normalized, params.previousYearRange),
  );

  const comparisons: PeriodComparisonBlock[] = [
    buildComparisonBlock(
      "month_over_month",
      "Month over month",
      formatMonthShort(params.currentMonthRange.startDate),
      formatMonthShort(params.previousMonthRange.startDate),
      currentMonthTotals,
      previousMonthTotals,
    ),
    buildComparisonBlock(
      "year_over_year",
      "Year over year",
      params.currentYearRange.startDate.slice(0, 4),
      params.previousYearRange.startDate.slice(0, 4),
      currentYearTotals,
      previousYearTotals,
    ),
  ];

  if (params.previousRange && previousTotals) {
    comparisons.unshift(
      buildComparisonBlock(
        "selected",
        "Selected vs previous period",
        "Selected period",
        comparisonLabel ?? "Previous period",
        currentTotals,
        previousTotals,
      ),
    );
  }

  const insights = generateFinancialInsights({
    periodLabel,
    comparisonLabel,
    selectedTotals: currentTotals,
    previousTotals,
    categories,
    needsWants,
    paymentMethods,
    selectedTxns,
    today: params.today,
    normalizedAll: normalized,
  });

  const validSelectedCategory =
    params.selectedCategoryKey &&
    categories.items.some((item) => item.key === params.selectedCategoryKey)
      ? params.selectedCategoryKey
      : (categories.items[0]?.key ?? null);

  return {
    today: params.today,
    timezone: params.timezone,
    query: {
      preset: params.preset,
      from: params.resolvedRange.startDate,
      to: params.resolvedRange.endDate,
      grain: params.grain,
      selectedCategoryKey: validSelectedCategory,
    },
    resolvedRange: params.resolvedRange,
    previousRange: params.previousRange,
    periodLabel,
    totalMatchingTransactions: selectedTxns.length,
    overview,
    timeSeries,
    categories,
    needsWants,
    savings,
    paymentMethods,
    comparisons,
    insights,
    monthlySummary,
  };
}

export { formatAnalyticsPercent };
