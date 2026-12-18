import Link from "next/link";
import { ChartPie, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { buttonStyles } from "@/components/ui/button";
import type { AnalyticsReportData } from "@/lib/analytics/types";
import type { DataResult } from "@/lib/transactions/types";
import { AnalyticsDateFilter } from "./analytics-date-filter";
import { AnalyticsExport } from "./analytics-export";
import { MonthlySummaryTable } from "./analytics-tables";
import { CategorySpendingSection } from "./category-spending-section";
import { FinancialInsights } from "./financial-insights";
import { FinancialOverview } from "./financial-overview";
import { IncomeExpenseChart } from "./income-expense-chart";
import { NeedsWantsSection } from "./needs-wants-section";
import { PaymentMethodSection } from "./payment-method-section";
import { PeriodComparisonSection } from "./period-comparison-section";
import { SavingsSection } from "./savings-section";

type AnalyticsPageViewProps = {
  result: DataResult<AnalyticsReportData>;
};

export function AnalyticsPageView({ result }: AnalyticsPageViewProps) {
  if (!result.ok) {
    return (
      <>
        <PageHeader
          eyebrow="Insights"
          title="Analytics"
          description="Track income, expenses, cash-flow savings, category breakdowns, payment methods, and financial insights."
        />
        <div className="space-y-4">
          <Alert variant="error">{result.error}</Alert>
          <div>
            <Link
              href="/analytics"
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              Try again
            </Link>
          </div>
        </div>
      </>
    );
  }

  const report = result.data;

  return (
    <>
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Track income, expenses, cash-flow savings, category breakdowns, payment methods, and deterministic financial insights."
        actions={<AnalyticsExport query={report.query} />}
      />

      <div className="space-y-6">
        <AnalyticsDateFilter
          key={`${report.query.preset}:${report.query.from}:${report.query.to}`}
          query={report.query}
          periodLabel={report.periodLabel}
          timezone={report.timezone}
        />

        <FinancialOverview overview={report.overview} />

        {report.totalMatchingTransactions === 0 ? (
          <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface px-5 py-12 text-center">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface-muted text-muted-foreground ring-1 ring-border">
              <ChartPie className="size-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold tracking-[-0.015em] text-foreground">
              No transactions in this reporting period
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">
              Try choosing a wider date range above, or record income and
              expense entries on the Transactions page to populate these charts.
            </p>
            <Link
              href="/transactions"
              className={buttonStyles({ size: "sm", className: "mt-5" })}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Go to Transactions
            </Link>
          </section>
        ) : null}

        <IncomeExpenseChart
          timeSeries={report.timeSeries}
          query={report.query}
        />

        <CategorySpendingSection
          categories={report.categories}
          initialSelectedKey={report.query.selectedCategoryKey}
        />

        <NeedsWantsSection needsWants={report.needsWants} />

        <SavingsSection savings={report.savings} />

        <PaymentMethodSection paymentMethods={report.paymentMethods} />

        <PeriodComparisonSection comparisons={report.comparisons} />

        <FinancialInsights insights={report.insights} />

        <MonthlySummaryTable rows={report.monthlySummary} />
      </div>
    </>
  );
}
