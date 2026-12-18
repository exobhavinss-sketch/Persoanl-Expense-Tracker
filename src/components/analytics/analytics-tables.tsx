"use client";

import { useState } from "react";
import { ArrowUpDown, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatAnalyticsPercent } from "@/lib/analytics/format";
import type { MonthlySummaryRow } from "@/lib/analytics/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import { AnalyticsSectionCard, EmptyAnalyticsBlock } from "./analytics-shared";

type MonthlySummaryTableProps = {
  rows: MonthlySummaryRow[];
};

export function MonthlySummaryTable({ rows }: MonthlySummaryTableProps) {
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const activeRows = rows.filter(
    (row) => row.incomeCount > 0 || row.expenseCount > 0,
  );

  const sorted =
    sortOrder === "newest" ? [...activeRows].reverse() : [...activeRows];

  return (
    <AnalyticsSectionCard
      title="Monthly financial summary"
      description="Month-by-month income, expenses, net savings, and savings rate inside your selected reporting period."
      actions={
        activeRows.length > 1 ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              setSortOrder((current) =>
                current === "newest" ? "oldest" : "newest",
              )
            }
          >
            <ArrowUpDown className="size-3.5" aria-hidden="true" />
            {sortOrder === "newest" ? "Newest first" : "Oldest first"}
          </Button>
        ) : null
      }
    >
      {sorted.length === 0 ? (
        <EmptyAnalyticsBlock
          icon={CalendarDays}
          title="No monthly transactions in this period"
          description="Monthly totals appear here once income or expense records exist in the selected range."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-medium text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">Month</th>
                <th className="px-3.5 py-2.5 text-right">Income</th>
                <th className="px-3.5 py-2.5 text-right">Expenses</th>
                <th className="px-3.5 py-2.5 text-right">Net savings</th>
                <th className="px-3.5 py-2.5 text-right">Savings rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sorted.map((row) => (
                <tr
                  key={row.monthKey}
                  className="transition-colors hover:bg-surface-muted/45"
                >
                  <td className="px-3.5 py-2.5 font-medium text-foreground">
                    {row.label}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-medium text-accent-strong tabular-nums">
                    {formatINRFromCents(row.incomeCents)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-medium text-foreground tabular-nums">
                    {formatINRFromCents(row.expenseCents)}
                  </td>
                  <td
                    className={cn(
                      "px-3.5 py-2.5 text-right font-medium tabular-nums",
                      row.netSavingsCents < 0
                        ? "text-danger"
                        : "text-foreground",
                    )}
                  >
                    {formatINRFromCents(row.netSavingsCents)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-muted-foreground tabular-nums">
                    {row.savingsRatePct !== null
                      ? formatAnalyticsPercent(row.savingsRatePct)
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AnalyticsSectionCard>
  );
}
