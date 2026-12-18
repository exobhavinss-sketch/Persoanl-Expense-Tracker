import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Flame,
  Hash,
  TrendingUp,
} from "lucide-react";
import type { FoodSummaryMetrics } from "@/lib/food/types";
import { formatINRFromCents } from "@/lib/transactions/format";

type FoodSummaryCardsProps = {
  summary: FoodSummaryMetrics;
  periodLabel: string;
};

export function FoodSummaryCards({
  summary,
  periodLabel,
}: FoodSummaryCardsProps) {
  const cards = [
    {
      label: "Today's food spend",
      value: formatINRFromCents(summary.todaySpentCents),
      sub: `${summary.todayCount} transaction${summary.todayCount === 1 ? "" : "s"} today`,
      icon: Calendar,
    },
    {
      label: "This week's spend",
      value: formatINRFromCents(summary.weekSpentCents),
      sub: `${summary.weekCount} transaction${summary.weekCount === 1 ? "" : "s"} this week`,
      icon: CalendarDays,
    },
    {
      label: "This month's spend",
      value: formatINRFromCents(summary.monthSpentCents),
      sub: `${summary.monthCount} transaction${summary.monthCount === 1 ? "" : "s"} this month`,
      icon: CalendarRange,
    },
    {
      label: "Average daily cost",
      value: formatINRFromCents(summary.averageDailyCents),
      sub:
        summary.rangeCount > 0
          ? `Across ${summary.rangeDayCount} day${summary.rangeDayCount === 1 ? "" : "s"}`
          : "No food spend in period",
      icon: TrendingUp,
    },
    {
      label: "Food transactions",
      value: String(summary.rangeCount),
      sub:
        summary.rangeCount > 0
          ? `${formatINRFromCents(summary.rangeTotalCents)} total`
          : periodLabel,
      icon: Hash,
    },
    {
      label: "Highest spending day",
      value: summary.highestDay
        ? formatINRFromCents(summary.highestDay.spentCents)
        : "—",
      sub: summary.highestDay
        ? `${summary.highestDay.label} (${summary.highestDay.count}x)`
        : "No expenses recorded",
      icon: Flame,
    },
  ] as const;

  return (
    <section
      aria-label="Food spending summary"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <article
            key={card.label}
            className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  {card.label}
                </p>
                <p className="mt-2 truncate text-2xl font-semibold tracking-[-0.025em] text-foreground tabular-nums">
                  {card.value}
                </p>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {card.sub}
                </p>
              </div>
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong ring-1 ring-accent/15">
                <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
              </span>
            </div>
          </article>
        );
      })}
    </section>
  );
}
