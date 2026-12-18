import { addDays, formatDayMonth, getWeekStart } from "@/lib/budgets/dates";
import { formatINRFromCents } from "@/lib/transactions/format";
import { formatAnalyticsPercent, formatSignedPointDelta } from "./format";
import type {
  CategoryAnalyticsData,
  FinancialInsight,
  NeedsWantsData,
  NormalizedTransaction,
  PaymentMethodAnalyticsData,
  PeriodTotals,
} from "./types";

type InsightInput = {
  periodLabel: string;
  comparisonLabel: string | null;
  selectedTotals: PeriodTotals;
  previousTotals: PeriodTotals | null;
  categories: CategoryAnalyticsData;
  needsWants: NeedsWantsData;
  paymentMethods: PaymentMethodAnalyticsData;
  selectedTxns: readonly NormalizedTransaction[];
  today: string;
  normalizedAll: readonly NormalizedTransaction[];
};

/**
 * Generates deterministic, data-backed financial insights. Insights are only
 * produced when sufficient transaction history exists, and never issue
 * unsupported financial recommendations.
 */
export function generateFinancialInsights(
  input: InsightInput,
): FinancialInsight[] {
  const insights: FinancialInsight[] = [];
  const {
    periodLabel,
    comparisonLabel,
    selectedTotals,
    previousTotals,
    categories,
    needsWants,
    paymentMethods,
    selectedTxns,
    today,
    normalizedAll,
  } = input;

  if (selectedTotals.expenseCount === 0 && selectedTotals.incomeCount === 0) {
    return insights;
  }

  // 1. Highest-spending category (requires at least 1 expense)
  if (categories.highestCategory && selectedTotals.expenseCents > 0) {
    const top = categories.highestCategory;
    insights.push({
      id: "top-category",
      title: `Highest spending was in ${top.name}`,
      description: `${top.name} accounted for ${formatINRFromCents(top.spentCents)} (${formatAnalyticsPercent(top.percentage)} of total expenses across ${top.transactionCount} ${top.transactionCount === 1 ? "expense" : "expenses"}).`,
      periodLabel,
      calculationNote: `${formatINRFromCents(top.spentCents)} ÷ ${formatINRFromCents(selectedTotals.expenseCents)} total expenses`,
      tone: "neutral",
    });
  }

  // 2. Period-over-period expense comparison (requires non-zero previous baseline)
  if (
    previousTotals &&
    comparisonLabel &&
    previousTotals.expenseCount > 0 &&
    previousTotals.expenseCents > 0 &&
    selectedTotals.expenseCount > 0
  ) {
    const diffCents = selectedTotals.expenseCents - previousTotals.expenseCents;
    const pct = Math.round(
      (Math.abs(diffCents) / previousTotals.expenseCents) * 1000,
    ) / 10;

    if (diffCents !== 0) {
      const increased = diffCents > 0;
      insights.push({
        id: "expense-trend",
        title: increased
          ? `Expenses rose ${formatAnalyticsPercent(pct)} vs previous period`
          : `Expenses fell ${formatAnalyticsPercent(pct)} vs previous period`,
        description: `Total expenses were ${formatINRFromCents(selectedTotals.expenseCents)} compared with ${formatINRFromCents(previousTotals.expenseCents)} in the prior period (${increased ? "+" : "−"}${formatINRFromCents(Math.abs(diffCents))}).`,
        periodLabel: `${periodLabel} vs ${comparisonLabel}`,
        calculationNote: `(${formatINRFromCents(selectedTotals.expenseCents)} − ${formatINRFromCents(previousTotals.expenseCents)}) ÷ ${formatINRFromCents(previousTotals.expenseCents)}`,
        tone: increased ? "warning" : "positive",
      });
    }
  }

  // 3. Savings rate change (requires positive income in both periods)
  if (
    previousTotals &&
    comparisonLabel &&
    selectedTotals.savingsRatePct !== null &&
    previousTotals.savingsRatePct !== null
  ) {
    const diffPoints =
      Math.round(
        (selectedTotals.savingsRatePct - previousTotals.savingsRatePct) * 10,
      ) / 10;

    if (diffPoints !== 0) {
      const improved = diffPoints > 0;
      insights.push({
        id: "savings-rate-shift",
        title: improved
          ? `Savings rate improved by ${formatSignedPointDelta(diffPoints)}`
          : `Savings rate declined by ${formatSignedPointDelta(Math.abs(diffPoints)).replace("+", "")}`,
        description: `Your savings rate moved from ${formatAnalyticsPercent(previousTotals.savingsRatePct)} to ${formatAnalyticsPercent(selectedTotals.savingsRatePct)}.`,
        periodLabel: `${periodLabel} vs ${comparisonLabel}`,
        calculationNote: `Net savings ÷ total income (${formatINRFromCents(selectedTotals.netSavingsCents)} ÷ ${formatINRFromCents(selectedTotals.incomeCents)})`,
        tone: improved ? "positive" : "warning",
      });
    }
  }

  // 4. Needs vs Wants comparison (only when classified transactions exist in both or meaningfully)
  const classifiedCents = needsWants.needCents + needsWants.wantCents;
  if (classifiedCents > 0 && (needsWants.needCents > 0 || needsWants.wantCents > 0)) {
    if (needsWants.wantCents > needsWants.needCents) {
      insights.push({
        id: "needs-wants-balance",
        title: "Wants exceeded Needs in this period",
        description: `Wants spending (${formatINRFromCents(needsWants.wantCents)}, ${formatAnalyticsPercent(needsWants.wantPct)}) was higher than Needs (${formatINRFromCents(needsWants.needCents)}, ${formatAnalyticsPercent(needsWants.needPct)}).${needsWants.unclassifiedCents > 0 ? ` ${formatINRFromCents(needsWants.unclassifiedCents)} remains unclassified.` : ""}`,
        periodLabel,
        calculationNote: "Classified expense transactions only",
        tone: "warning",
      });
    } else if (needsWants.needCents > needsWants.wantCents) {
      insights.push({
        id: "needs-wants-balance",
        title: "Needs accounted for most classified spending",
        description: `Needs spending (${formatINRFromCents(needsWants.needCents)}, ${formatAnalyticsPercent(needsWants.needPct)}) exceeded Wants (${formatINRFromCents(needsWants.wantCents)}, ${formatAnalyticsPercent(needsWants.wantPct)}).`,
        periodLabel,
        calculationNote: "Classified expense transactions only",
        tone: "positive",
      });
    }
  }

  // 5. Most-used payment method (requires at least 2 expenses)
  if (
    paymentMethods.mostUsedMethod &&
    selectedTotals.expenseCount >= 2
  ) {
    const method = paymentMethods.mostUsedMethod;
    insights.push({
      id: "top-payment-method",
      title: `Most frequently used payment method: ${method.name}`,
      description: `${method.name} was used for ${method.transactionCount} of ${selectedTotals.expenseCount} expenses, totaling ${formatINRFromCents(method.spentCents)} (${formatAnalyticsPercent(method.percentage)}).`,
      periodLabel,
      calculationNote: `${method.transactionCount} expenses via ${method.name}`,
      tone: "neutral",
    });
  }

  // 6. Largest single expense category (requires at least 2 expenses)
  const expensesOnly = selectedTxns.filter((t) => t.type === "expense");
  if (expensesOnly.length >= 2) {
    const largest = [...expensesOnly].sort(
      (a, b) => b.amountCents - a.amountCents,
    )[0];
    const cat = categories.items.find(
      (c) => c.categoryId === largest.categoryId,
    );
    const catLabel = cat?.name ?? "Uncategorized";
    const merchant = largest.merchantName?.trim() || "Untitled expense";

    insights.push({
      id: "largest-single-expense",
      title: `Largest single expense was in ${catLabel}`,
      description: `${merchant} (${formatDayMonth(largest.date)}) totaled ${formatINRFromCents(largest.amountCents)} under ${catLabel}.`,
      periodLabel,
      calculationNote: "Maximum single expense amount in selected range",
      tone: "neutral",
    });
  }

  // 7. Week-over-week check (only when both this week and last week have expenses)
  const thisWeekStart = getWeekStart(today);
  const lastWeekStart = addDays(thisWeekStart, -7);
  const lastWeekEnd = addDays(thisWeekStart, -1);

  let thisWeekExpense = 0;
  let lastWeekExpense = 0;
  for (const txn of normalizedAll) {
    if (txn.type !== "expense") continue;
    if (txn.date >= thisWeekStart && txn.date <= today) {
      thisWeekExpense += txn.amountCents;
    } else if (txn.date >= lastWeekStart && txn.date <= lastWeekEnd) {
      lastWeekExpense += txn.amountCents;
    }
  }

  if (thisWeekExpense > 0 && lastWeekExpense > 0 && thisWeekExpense !== lastWeekExpense) {
    const diff = thisWeekExpense - lastWeekExpense;
    const more = diff > 0;
    insights.push({
      id: "week-over-week",
      title: more
        ? `Spending this week is higher than last week`
        : `Spending this week is lower than last week`,
      description: `Week-to-date spending (${formatDayMonth(thisWeekStart)}–${formatDayMonth(today)}) is ${formatINRFromCents(thisWeekExpense)} versus ${formatINRFromCents(lastWeekExpense)} for the full prior week (${formatDayMonth(lastWeekStart)}–${formatDayMonth(lastWeekEnd)}).`,
      periodLabel: `Week of ${formatDayMonth(thisWeekStart)} vs ${formatDayMonth(lastWeekStart)}`,
      calculationNote: `${formatINRFromCents(thisWeekExpense)} vs ${formatINRFromCents(lastWeekExpense)}`,
      tone: more ? "warning" : "positive",
    });
  }

  return insights;
}
