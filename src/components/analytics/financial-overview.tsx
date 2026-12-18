import { Percent, PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import {
  formatAnalyticsPercent,
  formatSignedINRCents,
  formatSignedPercent,
  formatSignedPointDelta,
} from "@/lib/analytics/format";
import type { FinancialOverviewData } from "@/lib/analytics/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import { TrendPill } from "./analytics-shared";

type FinancialOverviewProps = {
  overview: FinancialOverviewData;
};

export function FinancialOverview({ overview }: FinancialOverviewProps) {
  const {
    current,
    comparisonLabel,
    incomeDelta,
    expenseDelta,
    savingsDelta,
    savingsRateDelta,
  } = overview;

  const cards = [
    {
      label: "Total income",
      icon: TrendingUp,
      value: formatINRFromCents(current.incomeCents),
      valueClassName: "text-accent-strong",
      subtext: `${current.incomeCount} ${current.incomeCount === 1 ? "deposit" : "deposits"}`,
      delta: incomeDelta
        ? {
            pill:
              incomeDelta.pctChange !== null
                ? formatSignedPercent(incomeDelta.pctChange)
                : formatSignedINRCents(incomeDelta.diffCents),
            polarity: incomeDelta.polarity,
            direction:
              incomeDelta.diffCents > 0
                ? ("up" as const)
                : incomeDelta.diffCents < 0
                  ? ("down" as const)
                  : ("flat" as const),
            detail: `${formatSignedINRCents(incomeDelta.diffCents)} vs ${comparisonLabel ?? "prior period"}`,
          }
        : null,
    },
    {
      label: "Total expenses",
      icon: TrendingDown,
      value: formatINRFromCents(current.expenseCents),
      valueClassName: "text-foreground",
      subtext: `${current.expenseCount} ${current.expenseCount === 1 ? "expense" : "expenses"}`,
      delta: expenseDelta
        ? {
            pill:
              expenseDelta.pctChange !== null
                ? formatSignedPercent(expenseDelta.pctChange)
                : formatSignedINRCents(expenseDelta.diffCents),
            polarity: expenseDelta.polarity,
            direction:
              expenseDelta.diffCents > 0
                ? ("up" as const)
                : expenseDelta.diffCents < 0
                  ? ("down" as const)
                  : ("flat" as const),
            detail: `${formatSignedINRCents(expenseDelta.diffCents)} vs ${comparisonLabel ?? "prior period"}`,
          }
        : null,
    },
    {
      label: "Net savings",
      icon: PiggyBank,
      value: formatINRFromCents(current.netSavingsCents),
      valueClassName:
        current.netSavingsCents < 0 ? "text-danger" : "text-foreground",
      subtext: "Income minus expenses (cash flow)",
      delta: savingsDelta
        ? {
            pill:
              savingsDelta.pctChange !== null
                ? formatSignedPercent(savingsDelta.pctChange)
                : formatSignedINRCents(savingsDelta.diffCents),
            polarity: savingsDelta.polarity,
            direction:
              savingsDelta.diffCents > 0
                ? ("up" as const)
                : savingsDelta.diffCents < 0
                  ? ("down" as const)
                  : ("flat" as const),
            detail: `${formatSignedINRCents(savingsDelta.diffCents)} vs ${comparisonLabel ?? "prior period"}`,
          }
        : null,
    },
    {
      label: "Savings rate",
      icon: Percent,
      value:
        current.savingsRatePct !== null
          ? formatAnalyticsPercent(current.savingsRatePct)
          : "No income",
      valueClassName:
        current.savingsRatePct === null
          ? "text-muted-foreground"
          : current.savingsRatePct < 0
            ? "text-danger"
            : "text-accent-strong",
      subtext:
        current.savingsRatePct !== null
          ? "Net savings ÷ total income"
          : "Requires positive income in period",
      delta:
        savingsRateDelta && savingsRateDelta.diffPoints !== null
          ? {
              pill: formatSignedPointDelta(savingsRateDelta.diffPoints),
              polarity: savingsRateDelta.polarity,
              direction:
                savingsRateDelta.diffPoints > 0
                  ? ("up" as const)
                  : savingsRateDelta.diffPoints < 0
                    ? ("down" as const)
                    : ("flat" as const),
              detail: `From ${formatAnalyticsPercent(savingsRateDelta.previousPct)} in prior period`,
            }
          : null,
    },
  ];

  return (
    <section aria-label="Financial overview">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <article
              key={card.label}
              className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)]"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xs font-medium text-muted-foreground">
                  {card.label}
                </h2>
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-muted-foreground">
                  <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
                </span>
              </div>

              <p
                className={cn(
                  "mt-3 text-[21px] leading-tight font-semibold tracking-[-0.03em] break-words tabular-nums",
                  card.valueClassName,
                )}
              >
                {card.value}
              </p>

              <p className="mt-1 text-[11px] leading-5 text-muted-foreground/85">
                {card.subtext}
              </p>

              {card.delta ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                  <TrendPill
                    label={card.delta.pill}
                    polarity={card.delta.polarity}
                    direction={card.delta.direction}
                  />
                  <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                    {card.delta.detail}
                  </span>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
