import Link from "next/link";
import { ArrowRight, PiggyBank, Sparkles } from "lucide-react";
import { AnalyticsSectionCard } from "@/components/analytics/analytics-shared";
import { BudgetProgressCard } from "@/components/budgets/budget-progress-card";
import { buttonStyles } from "@/components/ui/button";
import { formatBudgetDateRange, formatBudgetPercent } from "@/lib/budgets/format";
import type { FoodBudgetOverview, FoodInsightItem } from "@/lib/food/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";

type FoodBudgetsAndInsightsProps = {
  today: string;
  budgetOverview: FoodBudgetOverview;
  insights: FoodInsightItem[];
};

export function FoodBudgetsAndInsights({
  today,
  budgetOverview,
  insights,
}: FoodBudgetsAndInsightsProps) {
  const { activeBudgets, historicalBudgets, foodCategoriesForBudget } =
    budgetOverview;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <AnalyticsSectionCard
        className="xl:col-span-6"
        title="Food & groceries budgets"
        description="Live progress synced directly with your monthly and weekly category budgets."
        actions={
          <Link
            href="/budgets"
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            Manage budgets
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      >
        {activeBudgets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-8 text-center">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-surface text-muted-foreground ring-1 ring-border">
              <PiggyBank className="size-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-medium text-foreground">
              No active Food or Groceries budgets
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
              Create a monthly or weekly Food or Groceries budget on the Budgets
              page — every food expense here contributes automatically without
              double-counting.
            </p>
            <Link
              href="/budgets"
              className={cn(
                buttonStyles({ variant: "secondary", size: "sm" }),
                "mt-4",
              )}
            >
              Set a Food budget
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              {activeBudgets.map((budget) => (
                <BudgetProgressCard
                  key={budget.id}
                  budget={budget}
                  categories={foodCategoriesForBudget}
                  today={today}
                />
              ))}
            </div>

            {historicalBudgets.length > 0 ? (
              <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
                <p className="text-xs font-semibold text-foreground">
                  Recent past food budgets
                </p>
                <ul className="mt-2 divide-y divide-border/70 text-xs">
                  {historicalBudgets.slice(0, 4).map((b) => (
                    <li
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          {b.categoryName} ({b.period})
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatBudgetDateRange(b.startDate, b.endDate)}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-medium text-foreground">
                          {formatINRFromCents(b.spentCents)} /{" "}
                          {formatINRFromCents(b.allocatedCents)}
                        </p>
                        <p
                          className={cn(
                            "text-[11px]",
                            b.exceededCents > 0
                              ? "text-danger"
                              : "text-muted-foreground",
                          )}
                        >
                          {formatBudgetPercent(b.percentUsed)} used
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </AnalyticsSectionCard>

      <AnalyticsSectionCard
        className="xl:col-span-6"
        title="Food spending insights"
        description="Deterministic observations computed strictly from your recorded food expenses."
      >
        {insights.length === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-8 text-center">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-surface text-muted-foreground ring-1 ring-border">
              <Sparkles className="size-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-medium text-foreground">
              Not enough food expense data yet
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
              Insights on top meals, restaurant vs grocery share, weekday vs
              weekend patterns, and frequent spots appear once records exist.
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {insights.map((insight) => (
              <li
                key={insight.id}
                className={cn(
                  "rounded-xl border p-3.5",
                  insight.tone === "positive"
                    ? "border-accent/25 bg-accent-soft/40"
                    : insight.tone === "warning"
                      ? "border-amber-500/25 bg-amber-500/5"
                      : "border-border bg-surface-muted/35",
                )}
              >
                <p className="text-xs font-semibold text-foreground">
                  {insight.title}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {insight.description}
                </p>
                <p className="mt-2 text-[11px] font-medium text-muted-foreground/80">
                  {insight.detail}
                </p>
              </li>
            ))}
          </ul>
        )}
      </AnalyticsSectionCard>
    </div>
  );
}
