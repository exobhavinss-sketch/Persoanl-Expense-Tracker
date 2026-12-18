"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartPie, UtensilsCrossed } from "lucide-react";
import {
  ANALYTICS_CHART_COLORS,
  ANALYTICS_TOOLTIP_ITEM_STYLE,
  ANALYTICS_TOOLTIP_LABEL_STYLE,
  ANALYTICS_TOOLTIP_STYLE,
  AnalyticsSectionCard,
  EmptyAnalyticsBlock,
} from "@/components/analytics/analytics-shared";
import { formatCompactAxisINR } from "@/lib/analytics/format";
import type {
  FoodCategoryBreakdownItem,
  FoodChartPoint,
  MealBreakdownItem,
} from "@/lib/food/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";

type GrainTab = "daily" | "weekly" | "monthly";
type ViewTab = "bars" | "trend";

type FoodChartsProps = {
  dailySeries: FoodChartPoint[];
  weeklySeries: FoodChartPoint[];
  monthlySeries: FoodChartPoint[];
  categoryBreakdown: FoodCategoryBreakdownItem[];
  mealBreakdown: MealBreakdownItem[];
};

export function FoodCharts({
  dailySeries,
  weeklySeries,
  monthlySeries,
  categoryBreakdown,
  mealBreakdown,
}: FoodChartsProps) {
  const [grain, setGrain] = useState<GrainTab>("daily");
  const [view, setView] = useState<ViewTab>("bars");

  const activeSeries =
    grain === "daily"
      ? dailySeries
      : grain === "weekly"
        ? weeklySeries
        : monthlySeries;

  const hasSeriesSpend = activeSeries.some((p) => p.spentCents > 0);
  const hasCategoryData = categoryBreakdown.length > 0;
  const hasMealData = mealBreakdown.length > 0;

  return (
    <div className="space-y-6">
      <AnalyticsSectionCard
        title="Food spending over time"
        description="Daily, weekly, and monthly food expenditure with bar and trend views."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Spending chart interval"
              className="inline-flex rounded-xl border border-border bg-surface-muted p-0.5 text-xs"
            >
              {(
                [
                  { id: "daily", label: "Daily" },
                  { id: "weekly", label: "Weekly" },
                  { id: "monthly", label: "Monthly" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGrain(tab.id)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    grain === tab.id
                      ? "bg-surface text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div
              role="group"
              aria-label="Chart visual style"
              className="inline-flex rounded-xl border border-border bg-surface-muted p-0.5 text-xs"
            >
              {(
                [
                  { id: "bars", label: "Bars" },
                  { id: "trend", label: "Trend" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    view === tab.id
                      ? "bg-surface text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        }
      >
        {!hasSeriesSpend ? (
          <EmptyAnalyticsBlock
            icon={UtensilsCrossed}
            title="No food spending in this period"
            description="Add a food expense or choose another reporting period to view daily, weekly, and monthly trends."
          />
        ) : (
          <div className="h-[290px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {view === "bars" ? (
                <BarChart
                  data={activeSeries}
                  margin={{ top: 10, right: 10, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke={ANALYTICS_CHART_COLORS.grid}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tickFormatter={formatCompactAxisINR}
                    tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                  />
                  <Tooltip
                    contentStyle={ANALYTICS_TOOLTIP_STYLE}
                    labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                    itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                    labelFormatter={(_label, payload) =>
                      (payload?.[0]?.payload as FoodChartPoint | undefined)
                        ?.fullLabel ?? ""
                    }
                    formatter={(value) => [
                      formatINRFromCents(Number(value ?? 0)),
                      "Food Spend",
                    ]}
                  />
                  <Bar
                    dataKey="spentCents"
                    fill={ANALYTICS_CHART_COLORS.income}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              ) : (
                <LineChart
                  data={activeSeries}
                  margin={{ top: 10, right: 10, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke={ANALYTICS_CHART_COLORS.grid}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tickFormatter={formatCompactAxisINR}
                    tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                  />
                  <Tooltip
                    contentStyle={ANALYTICS_TOOLTIP_STYLE}
                    labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                    itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                    labelFormatter={(_label, payload) =>
                      (payload?.[0]?.payload as FoodChartPoint | undefined)
                        ?.fullLabel ?? ""
                    }
                    formatter={(value) => [
                      formatINRFromCents(Number(value ?? 0)),
                      "Food Spend",
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="spentCents"
                    stroke={ANALYTICS_CHART_COLORS.income}
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: ANALYTICS_CHART_COLORS.income }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </AnalyticsSectionCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AnalyticsSectionCard
          title="Food category breakdown"
          description="Share of spending across restaurants, groceries, online orders, snacks, and meals."
        >
          {!hasCategoryData ? (
            <EmptyAnalyticsBlock
              icon={ChartPie}
              title="No food categories yet"
              description="Category distribution appears automatically once food expenses are recorded."
            />
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-[230px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="spentCents"
                      nameKey="label"
                      innerRadius={56}
                      outerRadius={86}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={ANALYTICS_TOOLTIP_STYLE}
                      labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                      itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                      formatter={(value) => [
                        formatINRFromCents(Number(value ?? 0)),
                        "Spent",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2 text-xs">
                {categoryBreakdown.map((item) => (
                  <li
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-surface-muted/60"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-foreground">
                        {item.label}
                      </span>
                    </span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {formatINRFromCents(item.spentCents)} ·{" "}
                      {item.percentage.toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </AnalyticsSectionCard>

        <AnalyticsSectionCard
          title="Meal-wise spending"
          description="Comparison across breakfast, lunch, dinner, snacks, beverages, and other meals."
        >
          {!hasMealData ? (
            <EmptyAnalyticsBlock
              icon={UtensilsCrossed}
              title="No meal breakdown yet"
              description="Meal-wise totals update as soon as food expenses are tracked."
            />
          ) : (
            <div className="space-y-4">
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={mealBreakdown}
                    layout="vertical"
                    margin={{ top: 4, right: 14, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke={ANALYTICS_CHART_COLORS.grid}
                      strokeDasharray="3 3"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tickFormatter={formatCompactAxisINR}
                      tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={86}
                      tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.label }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={ANALYTICS_TOOLTIP_STYLE}
                      labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                      itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                      formatter={(value) => [
                        formatINRFromCents(Number(value ?? 0)),
                        "Spent",
                      ]}
                    />
                    <Bar
                      dataKey="spentCents"
                      fill={ANALYTICS_CHART_COLORS.income}
                      radius={[0, 6, 6, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {mealBreakdown.slice(0, 6).map((meal) => (
                  <div
                    key={meal.key}
                    className="rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs"
                  >
                    <p className="font-medium text-foreground">{meal.label}</p>
                    <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                      {formatINRFromCents(meal.spentCents)}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {meal.count}x · avg {formatINRFromCents(meal.averageCents)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </AnalyticsSectionCard>
      </div>
    </div>
  );
}
