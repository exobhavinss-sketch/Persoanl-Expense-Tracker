import {
  formatAnalyticsPercent,
  formatSignedINRCents,
  formatSignedPercent,
  formatSignedPointDelta,
} from "@/lib/analytics/format";
import type {
  MetricComparison,
  PeriodComparisonBlock,
} from "@/lib/analytics/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import { AnalyticsSectionCard, TrendPill } from "./analytics-shared";

type PeriodComparisonSectionProps = {
  comparisons: PeriodComparisonBlock[];
};

function ComparisonMetricRow({
  label,
  metric,
}: {
  label: string;
  metric: MetricComparison;
}) {
  const pillText =
    metric.pctChange !== null
      ? formatSignedPercent(metric.pctChange)
      : metric.diffCents === 0
        ? "0%"
        : "New";

  const direction =
    metric.diffCents > 0
      ? "up"
      : metric.diffCents < 0
        ? "down"
        : "flat";

  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
          {formatINRFromCents(metric.currentCents)}
        </p>
        <p className="text-[11px] text-muted-foreground tabular-nums">
          Prior: {formatINRFromCents(metric.previousCents)} (
          {formatSignedINRCents(metric.diffCents)})
        </p>
      </div>
      <TrendPill
        label={pillText}
        polarity={metric.polarity}
        direction={direction}
      />
    </div>
  );
}

export function PeriodComparisonSection({
  comparisons,
}: PeriodComparisonSectionProps) {
  return (
    <AnalyticsSectionCard
      title="Period comparisons"
      description="Compares current month, current year, and your selected period against their prior baselines. Lower expenses are marked favorable; lower income is marked unfavorable."
    >
      <div
        className={cn(
          "grid grid-cols-1 gap-4",
          comparisons.length >= 3 ? "xl:grid-cols-3" : "lg:grid-cols-2",
        )}
      >
        {comparisons.map((block) => (
          <article
            key={block.id}
            className="rounded-xl border border-border bg-surface-muted/35 p-4"
          >
            <div className="border-b border-border pb-3">
              <h3 className="text-sm font-semibold text-foreground">
                {block.title}
              </h3>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {block.currentLabel} vs {block.previousLabel}
              </p>
            </div>

            <div className="divide-y divide-border/80">
              <ComparisonMetricRow label="Income" metric={block.income} />
              <ComparisonMetricRow label="Expenses" metric={block.expenses} />
              <ComparisonMetricRow label="Net savings" metric={block.savings} />

              <div className="flex items-start justify-between gap-3 pt-2.5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Savings rate
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                    {formatAnalyticsPercent(block.savingsRate.currentPct)}
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    Prior: {formatAnalyticsPercent(block.savingsRate.previousPct)}
                  </p>
                </div>
                {block.savingsRate.diffPoints !== null ? (
                  <TrendPill
                    label={formatSignedPointDelta(block.savingsRate.diffPoints)}
                    polarity={block.savingsRate.polarity}
                    direction={
                      block.savingsRate.diffPoints > 0
                        ? "up"
                        : block.savingsRate.diffPoints < 0
                          ? "down"
                          : "flat"
                    }
                  />
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </AnalyticsSectionCard>
  );
}
