"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartPie } from "lucide-react";
import { BUDGET_STATUS_LABELS, formatBudgetPercent } from "@/lib/budgets/format";
import type { BudgetAnalytics, BudgetStatus } from "@/lib/budgets/types";
import { formatINRFromCents } from "@/lib/transactions/format";

type BudgetChartsProps = {
  analytics: BudgetAnalytics;
};

const CHART_COLORS = {
  accent: "#0f9f6e",
  accentStrong: "#0b7c55",
  allocated: "#cfe3d9",
  danger: "#b42318",
  grid: "#e8eeea",
  axis: "#5d6b65",
  label: "#0c1512",
} as const;

const STATUS_BAR_COLORS: Record<BudgetStatus, string> = {
  normal: CHART_COLORS.accent,
  moderate: "#f59e0b",
  approaching: "#f97316",
  exceeded: CHART_COLORS.danger,
};

const TOOLTIP_CONTENT_STYLE = {
  borderRadius: "12px",
  border: "1px solid #dfe7e2",
  background: "#ffffff",
  boxShadow: "0 12px 32px rgba(12,21,18,0.14)",
  fontSize: "12px",
} as const;

const TOOLTIP_LABEL_STYLE = {
  color: CHART_COLORS.label,
  fontWeight: 600,
} as const;

const TOOLTIP_ITEM_STYLE = {
  color: CHART_COLORS.axis,
} as const;

/** Compact INR for axis ticks (full INR is shown in tooltips). */
function formatCompactINR(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  const rupees = Math.abs(safe) / 100;
  const sign = safe < 0 ? "-" : "";

  if (rupees >= 1_00_00_000) {
    return `${sign}₹${(rupees / 1_00_00_000).toFixed(1)}Cr`;
  }

  if (rupees >= 1_00_000) {
    return `${sign}₹${(rupees / 1_00_000).toFixed(1)}L`;
  }

  if (rupees >= 1_000) {
    return `${sign}₹${(rupees / 1_000).toFixed(0)}k`;
  }

  return `${sign}₹${rupees.toFixed(0)}`;
}

function ChartCard({
  title,
  description,
  children,
  isEmpty = false,
  emptyTitle,
  emptyDescription,
}: {
  title: string;
  description: string;
  children: ReactNode;
  isEmpty?: boolean;
  emptyTitle: string;
  emptyDescription: string;
}) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5">
      <div>
        <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
          {title}
        </h3>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      </div>

      {isEmpty ? (
        <div className="mt-5 flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-8 text-center">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-surface text-muted-foreground ring-1 ring-border">
            <ChartPie className="size-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">
            {emptyTitle}
          </p>
          <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div className="mt-4">{children}</div>
      )}
    </section>
  );
}

export function BudgetCharts({ analytics }: BudgetChartsProps) {
  const {
    budgetComparison,
    categoryComparison,
    weeklyTrend,
    monthlyUtilization,
  } = analytics;

  const hasWeeklySpending = weeklyTrend.some((entry) => entry.spentCents > 0);
  const comparisonHeight = Math.max(220, budgetComparison.length * 46 + 44);
  const categoryHeight = Math.max(220, categoryComparison.length * 40 + 32);
  const utilizationHeight = Math.max(
    220,
    monthlyUtilization.length * 44 + 44,
  );

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <ChartCard
        title="Budget vs actual"
        description="Allocated target compared with live expense spending for each budget. Overall and category budgets are shown as separate targets, not summed together."
        isEmpty={budgetComparison.length === 0}
        emptyTitle="No budgets to compare"
        emptyDescription="Add a weekly or monthly budget to see target versus actual spending here."
      >
        <div style={{ height: comparisonHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={budgetComparison}
              layout="vertical"
              margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
              barGap={4}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_COLORS.grid}
                horizontal={false}
              />
              <XAxis
                type="number"
                tickFormatter={(value) => formatCompactINR(Number(value))}
                tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={108}
                tick={{ fontSize: 11, fill: CHART_COLORS.label }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_CONTENT_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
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
              <Bar
                dataKey="allocatedCents"
                name="Allocated"
                fill={CHART_COLORS.allocated}
                radius={[0, 6, 6, 0]}
                barSize={10}
                isAnimationActive={false}
              />
              <Bar
                dataKey="spentCents"
                name="Spent"
                fill={CHART_COLORS.accent}
                radius={[0, 6, 6, 0]}
                barSize={10}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="Weekly spending trend"
        description="Expense spending for the last 8 ISO weeks (Monday–Sunday), using each transaction's local calendar date."
        isEmpty={!hasWeeklySpending}
        emptyTitle="No expense spending yet"
        emptyDescription="Once expenses are recorded, their weekly totals will appear here."
      >
        <div style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={weeklyTrend}
              margin={{ top: 8, right: 16, bottom: 4, left: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_COLORS.grid}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={56}
                tickFormatter={(value) => formatCompactINR(Number(value))}
                tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_CONTENT_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
                labelFormatter={(label) => `Week of ${label}`}
                formatter={(value) => [
                  formatINRFromCents(Number(value)),
                  "Spent",
                ]}
              />
              <Line
                type="monotone"
                dataKey="spentCents"
                name="Spent"
                stroke={CHART_COLORS.accent}
                strokeWidth={2.5}
                dot={{ r: 3, fill: CHART_COLORS.accent, strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="Category comparison"
        description="Expense spending by category for the current calendar month. Smaller categories are grouped under Other."
        isEmpty={categoryComparison.length === 0}
        emptyTitle="No spending this month"
        emptyDescription="Record expenses this month to compare category totals here."
      >
        <div style={{ height: categoryHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryComparison}
              layout="vertical"
              margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_COLORS.grid}
                horizontal={false}
              />
              <XAxis
                type="number"
                tickFormatter={(value) => formatCompactINR(Number(value))}
                tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={108}
                tick={{ fontSize: 11, fill: CHART_COLORS.label }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_CONTENT_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
                cursor={{ fill: "rgba(15,159,110,0.06)" }}
                formatter={(value) => [
                  formatINRFromCents(Number(value)),
                  "Spent",
                ]}
              />
              <Bar
                dataKey="spentCents"
                name="Spent"
                fill={CHART_COLORS.accentStrong}
                radius={[0, 6, 6, 0]}
                barSize={14}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="Monthly budget utilization"
        description="Percent of each monthly budget used. The dashed line marks 100%; bars are colored by status band."
        isEmpty={monthlyUtilization.length === 0}
        emptyTitle="No monthly budgets yet"
        emptyDescription="Create a monthly budget to track how much of each target is used."
      >
        <div style={{ height: utilizationHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyUtilization}
              layout="vertical"
              margin={{ top: 8, right: 20, bottom: 4, left: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_COLORS.grid}
                horizontal={false}
              />
              <XAxis
                type="number"
                domain={[
                  0,
                  (dataMax: number) =>
                    Math.max(100, Math.ceil(dataMax / 20) * 20),
                ]}
                tickFormatter={(value) => `${value}%`}
                tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={132}
                tick={{ fontSize: 11, fill: CHART_COLORS.label }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_CONTENT_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
                cursor={{ fill: "rgba(15,159,110,0.06)" }}
                formatter={(value) => [
                  formatBudgetPercent(Number(value)),
                  "Used",
                ]}
              />
              <ReferenceLine
                x={100}
                stroke={CHART_COLORS.danger}
                strokeDasharray="4 4"
              />
              <Bar
                dataKey="percentUsed"
                name="Used"
                radius={[0, 6, 6, 0]}
                barSize={14}
                isAnimationActive={false}
              >
                {monthlyUtilization.map((entry) => (
                  <Cell
                    key={entry.label}
                    fill={STATUS_BAR_COLORS[entry.status]}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <ul
          aria-label="Utilization status colors"
          className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground"
        >
          {(Object.keys(STATUS_BAR_COLORS) as BudgetStatus[]).map((status) => (
            <li key={status} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: STATUS_BAR_COLORS[status] }}
              />
              {BUDGET_STATUS_LABELS[status]}
            </li>
          ))}
        </ul>
      </ChartCard>
    </div>
  );
}
