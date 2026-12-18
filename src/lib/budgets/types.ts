export type BudgetPeriod = "weekly" | "monthly";

export type BudgetStatus =
  | "normal"
  | "moderate"
  | "approaching"
  | "exceeded";

export type BudgetLifecycle = "upcoming" | "active" | "ended";

export type BudgetSummaryBasis = "overall" | "categories";

export type BudgetCategoryOption = Readonly<{
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
}>;

export type ExpenseTransactionRow = Readonly<{
  id?: string;
  amount: string | number;
  transaction_type: string;
  category_id: string | null;
  transaction_date: string;
}>;

export type BudgetItem = Readonly<{
  id: string;
  categoryId: string | null;
  categoryName: string;
  categoryIcon: string | null;
  period: BudgetPeriod;
  startDate: string;
  endDate: string;
  allocatedCents: number;
  allocatedInput: string;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
  status: BudgetStatus;
  lifecycle: BudgetLifecycle;
  exceededCents: number;
  transactionCount: number;
  createdAt: string;
  /** Short display label: category name, or "Overall". */
  label: string;
}>;

export type BudgetEditable = Readonly<{
  id: string;
  categoryId: string;
  budgetAmount: string;
  period: BudgetPeriod;
  startDate: string;
  endDate: string;
}>;

export type BudgetSummary = Readonly<{
  period: BudgetPeriod;
  /** e.g. "This month" / "This week". */
  label: string;
  basis: BudgetSummaryBasis;
  budgetCount: number;
  totalAllocatedCents: number;
  totalSpentCents: number;
  remainingCents: number;
  percentUsed: number;
  status: BudgetStatus;
}>;

export type BudgetComparisonDatum = Readonly<{
  name: string;
  fullName: string;
  allocatedCents: number;
  spentCents: number;
}>;

export type CategorySpendingDatum = Readonly<{
  name: string;
  spentCents: number;
}>;

export type WeeklySpendingDatum = Readonly<{
  weekStart: string;
  label: string;
  spentCents: number;
}>;

export type MonthlyUtilizationDatum = Readonly<{
  label: string;
  fullName: string;
  percentUsed: number;
  allocatedCents: number;
  spentCents: number;
  status: BudgetStatus;
}>;

export type OverspendingSummary = Readonly<{
  count: number;
  totalExceededCents: number;
  items: BudgetItem[];
}>;

export type BudgetAnalytics = Readonly<{
  budgetComparison: BudgetComparisonDatum[];
  categoryComparison: CategorySpendingDatum[];
  weeklyTrend: WeeklySpendingDatum[];
  monthlyUtilization: MonthlyUtilizationDatum[];
  overspending: OverspendingSummary;
}>;

export type BudgetSummaries = Readonly<{
  primary: BudgetSummary | null;
  monthly: BudgetSummary | null;
  weekly: BudgetSummary | null;
}>;

export type BudgetsPageData = Readonly<{
  today: string;
  timezone: string;
  items: BudgetItem[];
  categories: BudgetCategoryOption[];
  summaries: BudgetSummaries;
  analytics: BudgetAnalytics;
}>;

export type DashboardBudgetSnapshot = Readonly<{
  summary: BudgetSummary | null;
  summaryPeriod: BudgetPeriod | null;
  highestSpendingCategory: Readonly<{
    name: string;
    spentCents: number;
  }> | null;
}>;
