import type { ReactNode } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  ChartPie,
  CheckCircle2,
  PiggyBank,
  TrendingDown,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { buttonStyles } from "@/components/ui/button";
import {
  BUDGET_STATUS_LABELS,
  BUDGET_PERIOD_LABELS,
  formatBudgetDateRange,
  formatBudgetPercent,
  getBudgetDisplayName,
  getBudgetScopeLabel,
} from "@/lib/budgets/format";
import {
  formatMonthYear,
  getWeekRange,
} from "@/lib/budgets/dates";
import type { BudgetsPageData } from "@/lib/budgets/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import type { DataResult } from "@/lib/transactions/types";
import { cn } from "@/lib/utils/cn";
import { AddBudgetButton } from "./add-budget-button";
import { BudgetCharts } from "./budget-charts";
import { BudgetProgressCard } from "./budget-progress-card";
import { DeleteBudgetButton } from "./delete-budget-button";
import { EditBudgetButton } from "./edit-budget-button";
import {
  BUDGET_STATUS_STYLES,
  BudgetIcon,
  BudgetMetaBadge,
  BudgetStatusBadge,
} from "./budget-presentation";

type BudgetsPageViewProps = {
  result: DataResult<BudgetsPageData>;
};

type SummaryCardProps = {
  label: string;
  icon: LucideIcon;
  value: string;
  caption: string;
  valueClassName?: string;
};

function SummaryCard({
  label,
  icon: Icon,
  value,
  caption,
  valueClassName = "text-foreground",
}: SummaryCardProps) {
  return (
    <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)]">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-medium text-muted-foreground">{label}</h3>
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-muted-foreground">
          <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
        </span>
      </div>
      <p
        className={cn(
          "mt-3 text-[21px] leading-tight font-semibold tracking-[-0.03em] break-words tabular-nums",
          valueClassName,
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-muted-foreground/90">
        {caption}
      </p>
    </article>
  );
}

function EmptyPanel({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface px-5 py-12 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface-muted text-muted-foreground ring-1 ring-border">
        <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold tracking-[-0.015em] text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function BudgetsPageView({ result }: BudgetsPageViewProps) {
  if (!result.ok) {
    return (
      <>
        <PageHeader
          eyebrow="Planning"
          title="Budgets"
          description="Set weekly or monthly spending limits for overall expenses or specific categories, and track progress from live transaction data."
        />
        <div className="space-y-4">
          <Alert variant="error">{result.error}</Alert>
          <div>
            <Link
              href="/budgets"
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              Try again
            </Link>
          </div>
        </div>
      </>
    );
  }

  const { items, categories, summaries, analytics, today, timezone } =
    result.data;
  const summary = summaries.primary;

  const currentItems = items
    .filter((item) => item.lifecycle !== "ended")
    .sort((left, right) => {
      if (left.lifecycle !== right.lifecycle) {
        return left.lifecycle === "active" ? -1 : 1;
      }

      if (left.endDate !== right.endDate) {
        return left.endDate > right.endDate ? -1 : 1;
      }

      if (left.startDate !== right.startDate) {
        return left.startDate > right.startDate ? -1 : 1;
      }

      return left.label.localeCompare(right.label);
    });

  const historyItems = items
    .filter((item) => item.lifecycle === "ended")
    .sort((left, right) => {
      if (left.endDate !== right.endDate) {
        return left.endDate > right.endDate ? -1 : 1;
      }

      if (left.startDate !== right.startDate) {
        return left.startDate > right.startDate ? -1 : 1;
      }

      return left.label.localeCompare(right.label);
    });

  const activeCount = currentItems.filter(
    (item) => item.lifecycle === "active",
  ).length;
  const upcomingCount = currentItems.length - activeCount;
  const weekRange = getWeekRange(today);

  const snapshotHeading = summary
    ? summary.period === "monthly"
      ? `Monthly snapshot · ${formatMonthYear(today)}`
      : `Weekly snapshot · ${formatBudgetDateRange(weekRange.startDate, weekRange.endDate)}`
    : "Current budget snapshot";

  const snapshotNote = summary
    ? `${summary.basis === "overall" ? "Based on your active overall budget; category budgets are listed separately so totals are not double counted." : `Summed across ${summary.budgetCount} active category ${summary.budgetCount === 1 ? "budget" : "budgets"}, once per category.`}${summaries.monthly && summaries.weekly ? " Weekly budgets are tracked separately below." : ""}`
    : "No active monthly or weekly budget covers today. Create a budget to start tracking progress.";

  const summaryCards: SummaryCardProps[] = summary
    ? [
        {
          label: "Total allocated",
          icon: PiggyBank,
          value: formatINRFromCents(summary.totalAllocatedCents),
          caption:
            summary.period === "monthly"
              ? "Active monthly target"
              : "Active weekly target",
        },
        {
          label: "Total spent",
          icon: TrendingDown,
          value: formatINRFromCents(summary.totalSpentCents),
          caption: "Expense transactions inside budget dates",
        },
        {
          label: "Remaining",
          icon: Wallet,
          value: formatINRFromCents(summary.remainingCents),
          caption:
            summary.remainingCents < 0
              ? "Over allocated budget"
              : "Left in active budgets",
          valueClassName:
            summary.remainingCents < 0 ? "text-danger" : "text-foreground",
        },
        {
          label: "Overall utilization",
          icon: ChartPie,
          value: formatBudgetPercent(summary.percentUsed),
          caption: `${BUDGET_STATUS_LABELS[summary.status]} · ${formatINRFromCents(summary.totalSpentCents)} of ${formatINRFromCents(summary.totalAllocatedCents)}`,
          valueClassName: BUDGET_STATUS_STYLES[summary.status].text,
        },
      ]
    : [
        {
          label: "Total allocated",
          icon: PiggyBank,
          value: "—",
          caption: "No active budget",
          valueClassName: "text-muted-foreground",
        },
        {
          label: "Total spent",
          icon: TrendingDown,
          value: "—",
          caption: "No active budget",
          valueClassName: "text-muted-foreground",
        },
        {
          label: "Remaining",
          icon: Wallet,
          value: "—",
          caption: "No active budget",
          valueClassName: "text-muted-foreground",
        },
        {
          label: "Overall utilization",
          icon: ChartPie,
          value: "—",
          caption: "No active budget",
          valueClassName: "text-muted-foreground",
        },
      ];

  const overspending = analytics.overspending;

  return (
    <>
      <PageHeader
        eyebrow="Planning"
        title="Budgets"
        description="Set weekly or monthly spending limits for overall expenses or specific categories, and track progress from live transaction data."
        actions={<AddBudgetButton categories={categories} today={today} />}
      />

      <div className="space-y-8">
        <section aria-label="Budget summary">
          <div className="mb-3 flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                {snapshotHeading}
              </h2>
              {summary ? <BudgetStatusBadge status={summary.status} /> : null}
            </div>
            <p className="max-w-3xl text-xs leading-5 text-muted-foreground">
              {snapshotNote} Totals only count expense transactions within each
              budget&apos;s inclusive dates, with today determined in your
              profile timezone ({timezone}).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <SummaryCard key={card.label} {...card} />
            ))}
          </div>

          {summaries.monthly && summaries.weekly ? (
            <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-border bg-surface-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-foreground">
                  Weekly summary · {formatBudgetDateRange(weekRange.startDate, weekRange.endDate)}
                </span>
                <BudgetStatusBadge status={summaries.weekly.status} />
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                Allocated {formatINRFromCents(summaries.weekly.totalAllocatedCents)} · Spent{" "}
                {formatINRFromCents(summaries.weekly.totalSpentCents)} ·{" "}
                <span
                  className={cn(
                    "font-medium",
                    summaries.weekly.remainingCents < 0
                      ? "text-danger"
                      : "text-foreground",
                  )}
                >
                  {summaries.weekly.remainingCents < 0
                    ? `${formatINRFromCents(Math.abs(summaries.weekly.remainingCents))} over`
                    : `${formatINRFromCents(summaries.weekly.remainingCents)} left`}
                </span>{" "}
                ({formatBudgetPercent(summaries.weekly.percentUsed)})
              </p>
            </div>
          ) : null}
        </section>

        <section aria-label="Current budgets" className="space-y-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                Current &amp; upcoming budgets
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {currentItems.length === 0
                  ? "No active or upcoming budgets yet."
                  : `${activeCount} active · ${upcomingCount} upcoming`}
              </p>
            </div>
          </div>

          {currentItems.length === 0 ? (
            <EmptyPanel
              icon={PiggyBank}
              title={items.length === 0 ? "No budgets yet" : "No current budgets"}
              description={
                items.length === 0
                  ? "Create a weekly or monthly budget for all expenses or a single category. Progress is calculated automatically from your expense transactions."
                  : "All of your budgets have ended. Add a new weekly or monthly budget to keep tracking current spending."
              }
              action={
                <AddBudgetButton
                  categories={categories}
                  today={today}
                  label="Add budget"
                  size="sm"
                />
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {currentItems.map((budget) => (
                <BudgetProgressCard
                  key={budget.id}
                  budget={budget}
                  categories={categories}
                  today={today}
                />
              ))}
            </div>
          )}
        </section>

        <section aria-label="Budget analytics" className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
              Budget analytics
            </h2>
            <p className="mt-0.5 max-w-3xl text-xs leading-5 text-muted-foreground">
              Charts use live Supabase data scoped to your account. Weekly
              buckets follow ISO weeks (Monday–Sunday); monthly utilization
              shows your latest monthly budgets.
            </p>
          </div>

          <BudgetCharts analytics={analytics} />

          <section
            aria-label="Overspending summary"
            className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "inline-flex size-10 shrink-0 items-center justify-center rounded-xl ring-1",
                  overspending.count > 0
                    ? "bg-danger-soft text-danger ring-danger/15"
                    : "bg-accent-soft text-accent-strong ring-accent/15",
                )}
              >
                {overspending.count > 0 ? (
                  <AlertCircle className="size-[18px]" strokeWidth={1.9} />
                ) : (
                  <CheckCircle2 className="size-[18px]" strokeWidth={1.9} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                  Overspending summary
                </h3>
                {overspending.count > 0 ? (
                  <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                    {overspending.count} active{" "}
                    {overspending.count === 1 ? "budget is" : "budgets are"}{" "}
                    over limit by{" "}
                    <span className="font-medium text-danger">
                      {formatINRFromCents(overspending.totalExceededCents)}
                    </span>{" "}
                    in total.
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                    No active budget is over its limit right now. Warnings
                    appear automatically at each status band.
                  </p>
                )}
              </div>
            </div>

            {overspending.count > 0 ? (
              <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface-muted/30">
                {overspending.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-1 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium break-words text-foreground">
                        {getBudgetDisplayName(item)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatBudgetPercent(item.percentUsed)} used ·{" "}
                        {formatBudgetDateRange(item.startDate, item.endDate)}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-danger tabular-nums">
                      Over by {formatINRFromCents(item.exceededCents)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </section>

        <section aria-label="Budget history" className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
              Budget history
            </h2>
            <p className="mt-0.5 max-w-3xl text-xs leading-5 text-muted-foreground">
              Completed budgets with actual spending reconstructed live from
              your current expense transactions inside each budget&apos;s
              inclusive date range. Spending is never stored as a snapshot, so
              past figures reflect any transactions later added, edited, or
              deleted in that period.
            </p>
          </div>

          {historyItems.length === 0 ? (
            <EmptyPanel
              icon={CalendarDays}
              title="No completed budgets yet"
              description="Budgets move here automatically after their end date passes, with allocated, actual, remaining, and overspending totals."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(12,21,18,0.04)]">
              <ul className="divide-y divide-border">
                {historyItems.map((item) => (
                  <li key={item.id} className="px-4 py-4 sm:px-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground ring-1 ring-border"
                        >
                          <BudgetIcon
                            categoryId={item.categoryId}
                            categoryIcon={item.categoryIcon}
                            className="size-[18px]"
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-medium break-words text-foreground">
                              {item.categoryId
                                ? item.categoryName
                                : "Overall spending"}
                            </h3>
                            <BudgetMetaBadge tone="accent">
                              {BUDGET_PERIOD_LABELS[item.period]}
                            </BudgetMetaBadge>
                            <BudgetMetaBadge>
                              {getBudgetScopeLabel(item.categoryId)}
                            </BudgetMetaBadge>
                            <BudgetStatusBadge status={item.status} />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatBudgetDateRange(item.startDate, item.endDate)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                        <EditBudgetButton
                          budget={item}
                          categories={categories}
                          today={today}
                        />
                        <DeleteBudgetButton budget={item} />
                      </div>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-border pt-3 text-xs min-[440px]:grid-cols-4">
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Allocated</dt>
                        <dd className="mt-0.5 font-medium break-words text-foreground tabular-nums">
                          {formatINRFromCents(item.allocatedCents)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">
                          Actual spending
                        </dt>
                        <dd className="mt-0.5 font-medium break-words text-foreground tabular-nums">
                          {formatINRFromCents(item.spentCents)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Remaining</dt>
                        <dd
                          className={cn(
                            "mt-0.5 font-medium break-words tabular-nums",
                            item.remainingCents < 0
                              ? "text-danger"
                              : "text-foreground",
                          )}
                        >
                          {formatINRFromCents(item.remainingCents)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Overspent</dt>
                        <dd
                          className={cn(
                            "mt-0.5 font-medium break-words tabular-nums",
                            item.exceededCents > 0
                              ? "text-danger"
                              : "text-foreground",
                          )}
                        >
                          {item.exceededCents > 0
                            ? formatINRFromCents(item.exceededCents)
                            : "None"}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
