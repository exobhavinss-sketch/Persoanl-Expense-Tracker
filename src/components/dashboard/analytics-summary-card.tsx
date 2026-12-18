import Link from "next/link";
import { ArrowRight, ChartPie } from "lucide-react";
import { formatAnalyticsPercent } from "@/lib/analytics/format";
import type { DashboardAnalyticsSnapshot } from "@/lib/analytics/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import type { DataResult } from "@/lib/transactions/types";
import { cn } from "@/lib/utils/cn";

export function AnalyticsSummaryCard({
  result,
}: {
  result: DataResult<DashboardAnalyticsSnapshot>;
}) {
  if (!result.ok) {
    return (
      <section
        aria-label="Monthly analytics snapshot"
        className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
              <ChartPie className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Financial insights
              </h2>
              <p className="text-xs text-muted-foreground">
                Monthly cash-flow snapshot is unavailable right now.
              </p>
            </div>
          </div>
          <Link
            href="/analytics"
            className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-accent-strong hover:text-accent"
          >
            Open Analytics
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  const snapshot = result.data;

  return (
    <section
      aria-label="Monthly analytics snapshot"
      className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong ring-1 ring-accent/15">
            <ChartPie className="size-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
              {snapshot.monthLabel} cash-flow snapshot
            </h2>
            <p className="text-xs text-muted-foreground">
              {snapshot.incomeCents === 0 && snapshot.expenseCents === 0
                ? "No income or expenses recorded this month yet."
                : `${snapshot.expenseCount} ${snapshot.expenseCount === 1 ? "expense" : "expenses"} recorded this month.`}
            </p>
          </div>
        </div>

        <Link
          href="/analytics"
          className="inline-flex w-fit shrink-0 items-center gap-1 rounded text-xs font-medium text-accent-strong transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
        >
          View full analytics
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3.5 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Month income</dt>
          <dd className="mt-0.5 font-semibold text-accent-strong tabular-nums">
            {formatINRFromCents(snapshot.incomeCents)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Month expenses</dt>
          <dd className="mt-0.5 font-semibold text-foreground tabular-nums">
            {formatINRFromCents(snapshot.expenseCents)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Net savings</dt>
          <dd
            className={cn(
              "mt-0.5 font-semibold tabular-nums",
              snapshot.netSavingsCents < 0 ? "text-danger" : "text-foreground",
            )}
          >
            {formatINRFromCents(snapshot.netSavingsCents)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Savings rate</dt>
          <dd className="mt-0.5 font-semibold text-foreground tabular-nums">
            {snapshot.savingsRatePct !== null
              ? formatAnalyticsPercent(snapshot.savingsRatePct)
              : "No income"}
          </dd>
        </div>
      </dl>
    </section>
  );
}
