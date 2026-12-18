"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info } from "lucide-react";
import {
  formatAnalyticsPercent,
  formatCompactAxisINR,
} from "@/lib/analytics/format";
import type { SavingsAnalyticsData } from "@/lib/analytics/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import {
  ANALYTICS_CHART_COLORS,
  ANALYTICS_TOOLTIP_ITEM_STYLE,
  ANALYTICS_TOOLTIP_LABEL_STYLE,
  ANALYTICS_TOOLTIP_STYLE,
  AnalyticsSectionCard,
  EmptyAnalyticsBlock,
} from "./analytics-shared";

type SavingsSectionProps = {
  savings: SavingsAnalyticsData;
};

export function SavingsSection({ savings }: SavingsSectionProps) {
  const hasMonthlyActivity = savings.monthlySeries.some(
    (row) => row.incomeCount > 0 || row.expenseCount > 0,
  );

  return (
    <AnalyticsSectionCard
      title="Savings analytics"
      description="Tracks net cash-flow savings (Income minus Expenses) for the selected period. Negative values indicate net outflows."
    >
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-accent-strong" aria-hidden="true" />
          <p>
            <span className="font-medium text-foreground">Cash-flow note:</span>{" "}
            Net savings measures recorded income minus expenses inside the reporting
            window and is distinct from your actual bank or wallet balances.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Net savings
            </p>
            <p
              className={cn(
                "mt-1 text-lg font-semibold tabular-nums",
                savings.netSavingsCents < 0 ? "text-danger" : "text-accent-strong",
              )}
            >
              {formatINRFromCents(savings.netSavingsCents)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {formatINRFromCents(savings.totalIncomeCents)} in −{" "}
              {formatINRFromCents(savings.totalExpenseCents)} out
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Savings rate
            </p>
            <p
              className={cn(
                "mt-1 text-lg font-semibold tabular-nums",
                savings.savingsRatePct === null
                  ? "text-muted-foreground"
                  : savings.savingsRatePct < 0
                    ? "text-danger"
                    : "text-foreground",
              )}
            >
              {savings.savingsRatePct !== null
                ? formatAnalyticsPercent(savings.savingsRatePct)
                : "No income"}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Percentage of period income retained
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Best savings month
            </p>
            {savings.bestMonth ? (
              <>
                <p className="mt-1 text-lg font-semibold text-accent-strong tabular-nums">
                  {formatINRFromCents(savings.bestMonth.netSavingsCents)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {savings.bestMonth.label}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">—</p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Lowest savings month
            </p>
            {savings.lowestMonth ? (
              <>
                <p
                  className={cn(
                    "mt-1 text-lg font-semibold tabular-nums",
                    savings.lowestMonth.netSavingsCents < 0
                      ? "text-danger"
                      : "text-foreground",
                  )}
                >
                  {formatINRFromCents(savings.lowestMonth.netSavingsCents)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {savings.lowestMonth.label}
                </p>
              </>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                Requires at least two active months
              </p>
            )}
          </div>
        </div>

        {!hasMonthlyActivity ? (
          <EmptyAnalyticsBlock
            title="No monthly savings trend yet"
            description="Savings trend lines appear once income or expense transactions exist in the selected period."
          />
        ) : (
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={savings.monthlySeries}
                margin={{ top: 10, right: 16, bottom: 4, left: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={ANALYTICS_CHART_COLORS.grid}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={60}
                  tickFormatter={(value) => formatCompactAxisINR(Number(value))}
                  tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={ANALYTICS_TOOLTIP_STYLE}
                  labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                  itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                  formatter={(value) => [
                    formatINRFromCents(Number(value)),
                    "Net savings",
                  ]}
                />
                <ReferenceLine
                  y={0}
                  stroke={ANALYTICS_CHART_COLORS.danger}
                  strokeDasharray="4 4"
                />
                <Line
                  type="monotone"
                  dataKey="netSavingsCents"
                  name="Net savings"
                  stroke={ANALYTICS_CHART_COLORS.income}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: ANALYTICS_CHART_COLORS.income }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </AnalyticsSectionCard>
  );
}
