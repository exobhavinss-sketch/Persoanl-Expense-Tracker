import type { SpendingType, TransactionType } from "@/lib/transactions/types";

export const ANALYTICS_PRESETS = [
  "today",
  "yesterday",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
  "last_3_months",
  "last_6_months",
  "this_year",
  "last_year",
  "all_time",
  "custom",
] as const;

export type AnalyticsPreset = (typeof ANALYTICS_PRESETS)[number];

export const ANALYTICS_GRAINS = [
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;

export type AnalyticsGrain = (typeof ANALYTICS_GRAINS)[number];

export const ANALYTICS_EXPORT_SECTIONS = [
  "overview",
  "categories",
  "monthly",
  "payment-methods",
  "needs-wants",
] as const;

export type AnalyticsExportSection =
  (typeof ANALYTICS_EXPORT_SECTIONS)[number];

export const ANALYTICS_EXPORT_FORMATS = ["csv", "json"] as const;

export type AnalyticsExportFormat = (typeof ANALYTICS_EXPORT_FORMATS)[number];

export type AnalyticsQueryState = Readonly<{
  preset: AnalyticsPreset;
  from: string;
  to: string;
  grain: AnalyticsGrain;
  selectedCategoryKey: string | null;
}>;

export type AnalyticsDateRange = Readonly<{
  startDate: string;
  endDate: string;
}>;

export type AnalyticsTransactionRow = Readonly<{
  id: string;
  amount: string | number;
  transaction_type: string;
  category_id: string | null;
  spending_type: string | null;
  payment_method_id: string | null;
  merchant_name: string | null;
  transaction_date: string;
}>;

export type AnalyticsCategoryRow = Readonly<{
  id: string;
  name: string;
  transaction_type: string;
  icon: string | null;
  color: string | null;
}>;

export type AnalyticsPaymentMethodRow = Readonly<{
  id: string;
  name: string;
  payment_type: string;
}>;

export type PeriodTotals = Readonly<{
  incomeCents: number;
  expenseCents: number;
  netSavingsCents: number;
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
}>;

export type ComparisonPolarity = "positive" | "negative" | "neutral";

export type MetricComparison = Readonly<{
  currentCents: number;
  previousCents: number;
  diffCents: number;
  pctChange: number | null;
  polarity: ComparisonPolarity;
}>;

export type SavingsRateComparison = Readonly<{
  currentPct: number | null;
  previousPct: number | null;
  diffPoints: number | null;
  polarity: ComparisonPolarity;
}>;

export type FinancialOverviewData = Readonly<{
  current: PeriodTotals;
  previous: PeriodTotals | null;
  comparisonLabel: string | null;
  incomeDelta: MetricComparison | null;
  expenseDelta: MetricComparison | null;
  savingsDelta: MetricComparison | null;
  savingsRateDelta: SavingsRateComparison | null;
}>;

export type TimeSeriesDatum = Readonly<{
  bucketKey: string;
  label: string;
  incomeCents: number;
  expenseCents: number;
  netSavingsCents: number;
  savingsRatePct: number | null;
}>;

export type CategoryTransactionSample = Readonly<{
  id: string;
  title: string;
  amountCents: number;
  date: string;
  spendingType: SpendingType | null;
  paymentMethodName: string;
}>;

export type CategoryBreakdownItem = Readonly<{
  key: string;
  categoryId: string | null;
  name: string;
  color: string;
  icon: string | null;
  spentCents: number;
  percentage: number;
  transactionCount: number;
  averageCents: number;
  largestExpenseCents: number;
  needCents: number;
  wantCents: number;
  unclassifiedCents: number;
  recentTransactions: CategoryTransactionSample[];
}>;

export type CategoryAnalyticsData = Readonly<{
  totalExpenseCents: number;
  items: CategoryBreakdownItem[];
  highestCategory: CategoryBreakdownItem | null;
  lowestCategory: CategoryBreakdownItem | null;
}>;

export type NeedsWantsBucket = Readonly<{
  key: SpendingType;
  label: string;
  spentCents: number;
  percentage: number;
  transactionCount: number;
}>;

export type NeedsWantsMonthlyDatum = Readonly<{
  monthKey: string;
  label: string;
  needCents: number;
  wantCents: number;
  unclassifiedCents: number;
}>;

export type NeedsWantsData = Readonly<{
  totalExpenseCents: number;
  needCents: number;
  wantCents: number;
  unclassifiedCents: number;
  needPct: number;
  wantPct: number;
  unclassifiedPct: number;
  needsToWantsRatio: number | null;
  buckets: NeedsWantsBucket[];
  monthlySeries: NeedsWantsMonthlyDatum[];
}>;

export type MonthlySummaryRow = Readonly<{
  monthKey: string;
  label: string;
  incomeCents: number;
  expenseCents: number;
  netSavingsCents: number;
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
}>;

export type SavingsAnalyticsData = Readonly<{
  totalIncomeCents: number;
  totalExpenseCents: number;
  netSavingsCents: number;
  savingsRatePct: number | null;
  monthlySeries: MonthlySummaryRow[];
  bestMonth: MonthlySummaryRow | null;
  lowestMonth: MonthlySummaryRow | null;
}>;

export type PaymentMethodBreakdownItem = Readonly<{
  key: string;
  paymentMethodId: string | null;
  name: string;
  paymentType: string;
  spentCents: number;
  percentage: number;
  transactionCount: number;
  averageCents: number;
}>;

export type PaymentMethodAnalyticsData = Readonly<{
  totalExpenseCents: number;
  items: PaymentMethodBreakdownItem[];
  mostUsedMethod: PaymentMethodBreakdownItem | null;
  highestSpendingMethod: PaymentMethodBreakdownItem | null;
}>;

export type PeriodComparisonBlock = Readonly<{
  id: "selected" | "month_over_month" | "year_over_year";
  title: string;
  currentLabel: string;
  previousLabel: string;
  current: PeriodTotals;
  previous: PeriodTotals;
  income: MetricComparison;
  expenses: MetricComparison;
  savings: MetricComparison;
  savingsRate: SavingsRateComparison;
}>;

export type InsightTone = "positive" | "warning" | "neutral";

export type FinancialInsight = Readonly<{
  id: string;
  title: string;
  description: string;
  periodLabel: string;
  calculationNote: string;
  tone: InsightTone;
}>;

export type AnalyticsReportData = Readonly<{
  today: string;
  timezone: string;
  query: AnalyticsQueryState;
  resolvedRange: AnalyticsDateRange;
  previousRange: AnalyticsDateRange | null;
  periodLabel: string;
  totalMatchingTransactions: number;
  overview: FinancialOverviewData;
  timeSeries: TimeSeriesDatum[];
  categories: CategoryAnalyticsData;
  needsWants: NeedsWantsData;
  savings: SavingsAnalyticsData;
  paymentMethods: PaymentMethodAnalyticsData;
  comparisons: PeriodComparisonBlock[];
  insights: FinancialInsight[];
  monthlySummary: MonthlySummaryRow[];
}>;

export type DashboardAnalyticsSnapshot = Readonly<{
  monthLabel: string;
  incomeCents: number;
  expenseCents: number;
  netSavingsCents: number;
  savingsRatePct: number | null;
  expenseCount: number;
}>;

export type ExportableSectionResult = Readonly<{
  filenameBase: string;
  periodLabel: string;
  csv: string;
  json: Record<string, unknown>;
}>;

export type NormalizedTransaction = Readonly<{
  id: string;
  type: TransactionType;
  amountCents: number;
  categoryId: string | null;
  spendingType: SpendingType | null;
  paymentMethodId: string | null;
  merchantName: string | null;
  date: string;
}>;
