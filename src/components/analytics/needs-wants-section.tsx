"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatAnalyticsPercent,
  formatCompactAxisINR,
  formatRatio,
} from "@/lib/analytics/format";
import type { NeedsWantsData } from "@/lib/analytics/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import {
  ANALYTICS_CHART_COLORS,
  ANALYTICS_TOOLTIP_ITEM_STYLE,
  ANALYTICS_TOOLTIP_LABEL_STYLE,
  ANALYTICS_TOOLTIP_STYLE,
  AnalyticsSectionCard,
  EmptyAnalyticsBlock,
} from "./analytics-shared";

type NeedsWantsSectionProps = {
  needsWants: NeedsWantsData;
};

const BUCKET_COLORS = {
  need: ANALYTICS_CHART_COLORS.need,
  want: ANALYTICS_CHART_COLORS.want,
  unclassified: ANALYTICS_CHART_COLORS.unclassified,
} as const;

export function NeedsWantsSection({ needsWants }: NeedsWantsSectionProps) {
  const activeBuckets = needsWants.buckets.filter(
    (bucket) => bucket.spentCents > 0,
  );
  const hasMonthlyData = needsWants.monthlySeries.some(
    (row) => row.needCents > 0 || row.wantCents > 0 || row.unclassifiedCents > 0,
  );

  return (
    <AnalyticsSectionCard
      title="Needs vs Wants"
      description="Expense transactions only. Expenses without a Needs/Wants label are shown explicitly as Unclassified rather than assumed."
    >
      {needsWants.totalExpenseCents === 0 ? (
        <EmptyAnalyticsBlock
          title="No expense classifications in this period"
          description="Needs vs Wants comparisons appear once expense transactions are recorded in the selected range."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-border bg-surface-muted/45 p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Total Needs
              </p>
              <p className="mt-1 text-lg font-semibold text-accent-strong tabular-nums">
                {formatINRFromCents(needsWants.needCents)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {formatAnalyticsPercent(needsWants.needPct)} of expenses
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/45 p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Total Wants
              </p>
              <p className="mt-1 text-lg font-semibold text-amber-700 tabular-nums">
                {formatINRFromCents(needsWants.wantCents)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {formatAnalyticsPercent(needsWants.wantPct)} of expenses
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/45 p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Unclassified
              </p>
              <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">
                {formatINRFromCents(needsWants.unclassifiedCents)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {formatAnalyticsPercent(needsWants.unclassifiedPct)} of expenses
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/45 p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Needs-to-Wants ratio
              </p>
              <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">
                {formatRatio(needsWants.needsToWantsRatio)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {needsWants.wantCents > 0
                  ? "Needs ÷ Wants"
                  : "Requires Wants spending"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <h3 className="text-xs font-semibold text-foreground">
                Classification share
              </h3>
              <div className="mt-3 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeBuckets}
                      dataKey="spentCents"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {activeBuckets.map((bucket) => (
                        <Cell
                          key={bucket.key}
                          fill={BUCKET_COLORS[bucket.key]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={ANALYTICS_TOOLTIP_STYLE}
                      labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                      itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                      formatter={(value, name) => [
                        formatINRFromCents(Number(value)),
                        String(name),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
                {needsWants.buckets.map((bucket) => (
                  <li key={bucket.key} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full"
                      style={{ backgroundColor: BUCKET_COLORS[bucket.key] }}
                    />
                    {bucket.label}: {formatAnalyticsPercent(bucket.percentage)} (
                    {bucket.transactionCount})
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-border p-4">
              <h3 className="text-xs font-semibold text-foreground">
                Monthly Needs vs Wants
              </h3>
              {!hasMonthlyData ? (
                <EmptyAnalyticsBlock
                  title="No monthly classification breakdown"
                  description="Monthly Needs vs Wants bars appear once expenses exist."
                  className="mt-3 min-h-[230px]"
                />
              ) : (
                <div className="mt-3 h-[250px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={needsWants.monthlySeries}
                      margin={{ top: 8, right: 12, bottom: 4, left: 4 }}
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
                        width={56}
                        tickFormatter={(value) =>
                          formatCompactAxisINR(Number(value))
                        }
                        tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={ANALYTICS_TOOLTIP_STYLE}
                        labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                        itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                        formatter={(value, name) => [
                          formatINRFromCents(Number(value)),
                          String(name),
                        ]}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                        iconType="circle"
                        iconSize={8}
                      />
                      <Bar
                        dataKey="needCents"
                        name="Needs"
                        fill={BUCKET_COLORS.need}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={22}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="wantCents"
                        name="Wants"
                        fill={BUCKET_COLORS.want}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={22}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="unclassifiedCents"
                        name="Unclassified"
                        fill={BUCKET_COLORS.unclassified}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={22}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AnalyticsSectionCard>
  );
}
