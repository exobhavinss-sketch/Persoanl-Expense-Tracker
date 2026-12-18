"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatAnalyticsPercent, formatCompactAxisINR } from "@/lib/analytics/format";
import type { CategoryAnalyticsData } from "@/lib/analytics/types";
import { formatINRFromCents, formatTransactionDate } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import {
  ANALYTICS_CHART_COLORS,
  ANALYTICS_TOOLTIP_ITEM_STYLE,
  ANALYTICS_TOOLTIP_LABEL_STYLE,
  ANALYTICS_TOOLTIP_STYLE,
  AnalyticsSectionCard,
  CategoryIconGlyph,
  EmptyAnalyticsBlock,
} from "./analytics-shared";

type CategorySpendingSectionProps = {
  categories: CategoryAnalyticsData;
  initialSelectedKey: string | null;
};

export function CategorySpendingSection({
  categories,
  initialSelectedKey,
}: CategorySpendingSectionProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(
    initialSelectedKey ?? categories.items[0]?.key ?? null,
  );

  const selectedCategory =
    categories.items.find((item) => item.key === selectedKey) ??
    categories.items[0] ??
    null;

  const barHeight = Math.max(240, Math.min(categories.items.length, 10) * 38 + 28);
  const topBarItems = categories.items.slice(0, 10);

  return (
    <AnalyticsSectionCard
      title="Category-wise spending"
      description="Expense categories only. Select any category in the table or chart to inspect its spending breakdown and recent expenses."
    >
      {categories.items.length === 0 ? (
        <EmptyAnalyticsBlock
          title="No category expenses in this period"
          description="Only expense transactions appear here. Add expenses or adjust your reporting period."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface-muted/50 px-4 py-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Highest-spending category
              </p>
              {categories.highestCategory ? (
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {categories.highestCategory.name}
                  </p>
                  <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                    {formatINRFromCents(categories.highestCategory.spentCents)} (
                    {formatAnalyticsPercent(categories.highestCategory.percentage)})
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">—</p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/50 px-4 py-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Lowest-spending active category
              </p>
              {categories.lowestCategory ? (
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {categories.lowestCategory.name}
                  </p>
                  <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                    {formatINRFromCents(categories.lowestCategory.spentCents)} (
                    {formatAnalyticsPercent(categories.lowestCategory.percentage)})
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  Requires at least two categories with expenses
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <h3 className="text-xs font-semibold text-foreground">
                Share of expenses (Donut)
              </h3>
              <div className="mt-3 h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categories.items}
                      dataKey="spentCents"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={88}
                      paddingAngle={2}
                      isAnimationActive={false}
                      onClick={(_data, index) => {
                        const clicked = categories.items[index];
                        if (clicked) setSelectedKey(clicked.key);
                      }}
                    >
                      {categories.items.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={entry.color}
                          className="cursor-pointer outline-none"
                          opacity={
                            !selectedCategory || selectedCategory.key === entry.key
                              ? 1
                              : 0.45
                          }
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
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
                {categories.items.slice(0, 8).map((entry) => (
                  <li key={entry.key}>
                    <button
                      type="button"
                      onClick={() => setSelectedKey(entry.key)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded px-1 py-0.5 transition-colors hover:text-foreground",
                        selectedCategory?.key === entry.key &&
                          "bg-surface-muted font-medium text-foreground",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="size-2 rounded-full"
                        style={{ backgroundColor: entry.color }}
                      />
                      {entry.name} ({formatAnalyticsPercent(entry.percentage)})
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-border p-4">
              <h3 className="text-xs font-semibold text-foreground">
                Spending by category (Top {topBarItems.length})
              </h3>
              <div className="mt-3 w-full" style={{ height: barHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topBarItems}
                    layout="vertical"
                    margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={ANALYTICS_CHART_COLORS.grid}
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tickFormatter={(value) => formatCompactAxisINR(Number(value))}
                      tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={112}
                      tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.label }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={ANALYTICS_TOOLTIP_STYLE}
                      labelStyle={ANALYTICS_TOOLTIP_LABEL_STYLE}
                      itemStyle={ANALYTICS_TOOLTIP_ITEM_STYLE}
                      cursor={{ fill: "rgba(15,159,110,0.06)" }}
                      formatter={(value) => [
                        formatINRFromCents(Number(value)),
                        "Spent",
                      ]}
                    />
                    <Bar
                      dataKey="spentCents"
                      name="Spent"
                      radius={[0, 6, 6, 0]}
                      barSize={14}
                      isAnimationActive={false}
                      onClick={(_data, index) => {
                        const clicked = topBarItems[index];
                        if (clicked) setSelectedKey(clicked.key);
                      }}
                    >
                      {topBarItems.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={entry.color}
                          className="cursor-pointer"
                          opacity={
                            !selectedCategory || selectedCategory.key === entry.key
                              ? 1
                              : 0.45
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[440px] text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-medium text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5">Category</th>
                    <th className="px-3.5 py-2.5 text-right">Amount</th>
                    <th className="px-3.5 py-2.5 text-right">Share</th>
                    <th className="px-3.5 py-2.5 text-right">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {categories.items.map((item) => {
                    const active = selectedCategory?.key === item.key;

                    return (
                      <tr
                        key={item.key}
                        onClick={() => setSelectedKey(item.key)}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-surface-muted/60",
                          active && "bg-accent-soft/45",
                        )}
                      >
                        <td className="px-3.5 py-2.5 font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate">{item.name}</span>
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-medium text-foreground tabular-nums">
                          {formatINRFromCents(item.spentCents)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right text-muted-foreground tabular-nums">
                          {formatAnalyticsPercent(item.percentage)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right text-muted-foreground tabular-nums">
                          {item.transactionCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {selectedCategory ? (
              <div className="rounded-xl border border-border bg-surface-muted/35 p-4">
                <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface text-foreground ring-1 ring-border">
                      <CategoryIconGlyph
                        iconKey={selectedCategory.icon}
                        className="size-4"
                      />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {selectedCategory.name}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        {selectedCategory.transactionCount}{" "}
                        {selectedCategory.transactionCount === 1
                          ? "expense"
                          : "expenses"}{" "}
                        · {formatAnalyticsPercent(selectedCategory.percentage)} of
                        spending
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                    {formatINRFromCents(selectedCategory.spentCents)}
                  </p>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Average expense</dt>
                    <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                      {formatINRFromCents(selectedCategory.averageCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Largest expense</dt>
                    <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                      {formatINRFromCents(selectedCategory.largestExpenseCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Needs vs Wants</dt>
                    <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                      {formatINRFromCents(selectedCategory.needCents)} /{" "}
                      {formatINRFromCents(selectedCategory.wantCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Unclassified</dt>
                    <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                      {formatINRFromCents(selectedCategory.unclassifiedCents)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 border-t border-border pt-3">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Latest expenses in {selectedCategory.name}
                  </p>
                  <ul className="mt-2 divide-y divide-border/80">
                    {selectedCategory.recentTransactions.map((txn) => (
                      <li
                        key={txn.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {txn.title}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {formatTransactionDate(txn.date)} ·{" "}
                            {txn.paymentMethodName}
                          </p>
                        </div>
                        <span className="shrink-0 font-medium text-foreground tabular-nums">
                          {formatINRFromCents(txn.amountCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </AnalyticsSectionCard>
  );
}
