"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, LineChart as LineChartIcon } from "lucide-react";
import { ANALYTICS_GRAIN_LABELS } from "@/lib/analytics/dates";
import { formatCompactAxisINR } from "@/lib/analytics/format";
import {
  ANALYTICS_GRAINS,
  type AnalyticsGrain,
  type AnalyticsQueryState,
  type TimeSeriesDatum,
} from "@/lib/analytics/types";
import { buildAnalyticsHref } from "@/lib/analytics/validation";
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

type IncomeExpenseChartProps = {
  timeSeries: TimeSeriesDatum[];
  query: AnalyticsQueryState;
};

export function IncomeExpenseChart({
  timeSeries,
  query,
}: IncomeExpenseChartProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [chartType, setChartType] = useState<"bar" | "line">("bar");

  const hasActivity = timeSeries.some(
    (point) => point.incomeCents > 0 || point.expenseCents > 0,
  );

  const handleGrainChange = (grain: AnalyticsGrain) => {
    const href = buildAnalyticsHref({
      preset: query.preset,
      from: query.from,
      to: query.to,
      grain,
      selectedCategoryKey: query.selectedCategoryKey,
    });

    startTransition(() => {
      router.push(href);
    });
  };

  return (
    <AnalyticsSectionCard
      title="Income vs Expenses"
      description="Cash inflows, outflows, and net savings across your selected reporting period."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Aggregation interval"
            className="inline-flex rounded-xl border border-border bg-surface-muted p-0.5"
          >
            {ANALYTICS_GRAINS.map((grain) => {
              const active = query.grain === grain;
              return (
                <button
                  key={grain}
                  type="button"
                  disabled={isPending}
                  onClick={() => handleGrainChange(grain)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35",
                    active
                      ? "bg-surface text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {ANALYTICS_GRAIN_LABELS[grain]}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Chart style"
            className="inline-flex rounded-xl border border-border bg-surface-muted p-0.5"
          >
            <button
              type="button"
              onClick={() => setChartType("bar")}
              aria-pressed={chartType === "bar"}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                chartType === "bar"
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <BarChart3 className="size-3.5" aria-hidden="true" />
              Bars
            </button>
            <button
              type="button"
              onClick={() => setChartType("line")}
              aria-pressed={chartType === "line"}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                chartType === "line"
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LineChartIcon className="size-3.5" aria-hidden="true" />
              Trend
            </button>
          </div>
        </div>
      }
    >
      {!hasActivity ? (
        <EmptyAnalyticsBlock
          title="No income or expenses in this period"
          description="Record transactions or widen your date filter to view income, expenses, and net savings over time."
        />
      ) : (
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === "bar" ? (
              <BarChart
                data={timeSeries}
                margin={{ top: 8, right: 16, bottom: 4, left: 4 }}
                barGap={4}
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
                  cursor={{ fill: "rgba(15,159,110,0.06)" }}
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
                <ReferenceLine y={0} stroke={ANALYTICS_CHART_COLORS.grid} />
                <Bar
                  dataKey="incomeCents"
                  name="Income"
                  fill={ANALYTICS_CHART_COLORS.income}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="expenseCents"
                  name="Expenses"
                  fill={ANALYTICS_CHART_COLORS.expense}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              </BarChart>
            ) : (
              <LineChart
                data={timeSeries}
                margin={{ top: 8, right: 16, bottom: 4, left: 4 }}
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
                <ReferenceLine y={0} stroke={ANALYTICS_CHART_COLORS.grid} />
                <Line
                  type="monotone"
                  dataKey="incomeCents"
                  name="Income"
                  stroke={ANALYTICS_CHART_COLORS.income}
                  strokeWidth={2.2}
                  dot={{ r: 2.5 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="expenseCents"
                  name="Expenses"
                  stroke={ANALYTICS_CHART_COLORS.expense}
                  strokeWidth={2.2}
                  dot={{ r: 2.5 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="netSavingsCents"
                  name="Net savings"
                  stroke={ANALYTICS_CHART_COLORS.savings}
                  strokeDasharray="4 3"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </AnalyticsSectionCard>
  );
}
