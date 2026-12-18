"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CreditCard } from "lucide-react";
import {
  formatAnalyticsPercent,
  formatCompactAxisINR,
} from "@/lib/analytics/format";
import type { PaymentMethodAnalyticsData } from "@/lib/analytics/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import {
  ANALYTICS_CHART_COLORS,
  ANALYTICS_TOOLTIP_ITEM_STYLE,
  ANALYTICS_TOOLTIP_LABEL_STYLE,
  ANALYTICS_TOOLTIP_STYLE,
  AnalyticsSectionCard,
  EmptyAnalyticsBlock,
} from "./analytics-shared";

type PaymentMethodSectionProps = {
  paymentMethods: PaymentMethodAnalyticsData;
};

export function PaymentMethodSection({
  paymentMethods,
}: PaymentMethodSectionProps) {
  const chartHeight = Math.max(220, paymentMethods.items.length * 40 + 28);

  return (
    <AnalyticsSectionCard
      title="Payment method analytics"
      description="Expense spending broken down by your configured payment methods (Cash, UPI, Google Pay, Samsung Wallet, cards, bank transfers, and other methods)."
    >
      {paymentMethods.items.length === 0 ? (
        <EmptyAnalyticsBlock
          icon={CreditCard}
          title="No payment method spending in this period"
          description="Record expense transactions to see how spending is distributed across your payment methods."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface-muted/45 px-4 py-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Highest-spending payment method
              </p>
              {paymentMethods.highestSpendingMethod ? (
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {paymentMethods.highestSpendingMethod.name}
                  </p>
                  <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                    {formatINRFromCents(
                      paymentMethods.highestSpendingMethod.spentCents,
                    )}{" "}
                    (
                    {formatAnalyticsPercent(
                      paymentMethods.highestSpendingMethod.percentage,
                    )}
                    )
                  </p>
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/45 px-4 py-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Most frequently used payment method
              </p>
              {paymentMethods.mostUsedMethod ? (
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {paymentMethods.mostUsedMethod.name}
                  </p>
                  <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                    {paymentMethods.mostUsedMethod.transactionCount}{" "}
                    {paymentMethods.mostUsedMethod.transactionCount === 1
                      ? "expense"
                      : "expenses"}
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <h3 className="text-xs font-semibold text-foreground">
                Amount spent per payment method
              </h3>
              <div className="mt-3 w-full" style={{ height: chartHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={paymentMethods.items}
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
                      tickFormatter={(value) =>
                        formatCompactAxisINR(Number(value))
                      }
                      tick={{ fontSize: 11, fill: ANALYTICS_CHART_COLORS.axis }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={116}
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
                      fill={ANALYTICS_CHART_COLORS.savings}
                      radius={[0, 6, 6, 0]}
                      barSize={14}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[440px] text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-medium text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5">Payment method</th>
                    <th className="px-3.5 py-2.5 text-right">Amount spent</th>
                    <th className="px-3.5 py-2.5 text-right">Share</th>
                    <th className="px-3.5 py-2.5 text-right">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paymentMethods.items.map((item) => (
                    <tr
                      key={item.key}
                      className="transition-colors hover:bg-surface-muted/45"
                    >
                      <td className="px-3.5 py-2.5 font-medium text-foreground">
                        {item.name}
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
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AnalyticsSectionCard>
  );
}
