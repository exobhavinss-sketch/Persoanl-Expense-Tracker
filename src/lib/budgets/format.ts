import { formatTransactionDate } from "@/lib/transactions/format";
import type { BudgetItem, BudgetPeriod, BudgetStatus } from "./types";

export const BUDGET_PERIOD_LABELS: Record<BudgetPeriod, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
};

export const BUDGET_STATUS_LABELS: Record<BudgetStatus, string> = {
  normal: "Normal",
  moderate: "Moderate",
  approaching: "Approaching limit",
  exceeded: "Exceeded",
};

const percentFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 1,
});

/** Formats a utilization percentage stored to one decimal place. */
export function formatBudgetPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${percentFormatter.format(Math.round(safe * 10) / 10)}%`;
}

export function formatBudgetDateRange(
  startDate: string,
  endDate: string,
): string {
  return `${formatTransactionDate(startDate)} – ${formatTransactionDate(endDate)}`;
}

export function getBudgetScopeLabel(categoryId: string | null): string {
  return categoryId ? "Category" : "Overall";
}

export function getBudgetShortLabel(
  categoryId: string | null,
  categoryName: string,
): string {
  return categoryId ? categoryName : "Overall";
}

export function getBudgetDisplayName(
  item: Pick<BudgetItem, "categoryId" | "label" | "period">,
): string {
  const period = BUDGET_PERIOD_LABELS[item.period].toLowerCase();
  return item.categoryId
    ? `${item.label} ${period} budget`
    : `Overall ${period} budget`;
}
