import { Alert } from "@/components/ui/alert";
import {
  BUDGET_PERIOD_LABELS,
  formatBudgetDateRange,
  formatBudgetPercent,
  getBudgetDisplayName,
  getBudgetScopeLabel,
} from "@/lib/budgets/format";
import type { BudgetCategoryOption, BudgetItem } from "@/lib/budgets/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import { DeleteBudgetButton } from "./delete-budget-button";
import { EditBudgetButton } from "./edit-budget-button";
import {
  BUDGET_STATUS_STYLES,
  BudgetIcon,
  BudgetMetaBadge,
  BudgetStatusBadge,
} from "./budget-presentation";

type BudgetProgressCardProps = {
  budget: BudgetItem;
  categories: BudgetCategoryOption[];
  today: string;
};

export function BudgetProgressCard({
  budget,
  categories,
  today,
}: BudgetProgressCardProps) {
  const title = budget.categoryId ? budget.categoryName : "Overall spending";
  const clampedPercent = Math.min(100, Math.max(0, budget.percentUsed));
  const remainingValue =
    budget.exceededCents > 0
      ? budget.exceededCents
      : Math.max(0, budget.remainingCents);

  return (
    <article
      className={cn(
        "min-w-0 rounded-2xl border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5",
        budget.status === "exceeded" ? "border-danger/25" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex size-10 shrink-0 items-center justify-center rounded-xl ring-1",
              budget.categoryId
                ? "bg-surface-muted text-foreground ring-border"
                : "bg-accent-soft text-accent-strong ring-accent/15",
            )}
          >
            <BudgetIcon
              categoryId={budget.categoryId}
              categoryIcon={budget.categoryIcon}
              className="size-[18px]"
            />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold tracking-[-0.01em] break-words text-foreground">
              {title}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <BudgetMetaBadge tone="accent">
                {BUDGET_PERIOD_LABELS[budget.period]}
              </BudgetMetaBadge>
              <BudgetMetaBadge>
                {getBudgetScopeLabel(budget.categoryId)}
              </BudgetMetaBadge>
              <BudgetStatusBadge status={budget.status} />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {formatBudgetDateRange(budget.startDate, budget.endDate)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <EditBudgetButton
            budget={budget}
            categories={categories}
            today={today}
          />
          <DeleteBudgetButton budget={budget} />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span
            className={cn(
              "font-medium tabular-nums",
              BUDGET_STATUS_STYLES[budget.status].text,
            )}
          >
            {formatBudgetPercent(budget.percentUsed)} used
          </span>
          <span className="text-muted-foreground">
            {budget.transactionCount}{" "}
            {budget.transactionCount === 1 ? "expense" : "expenses"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`${getBudgetDisplayName(budget)} utilization`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedPercent}
          aria-valuetext={`${formatBudgetPercent(budget.percentUsed)} used`}
          className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted ring-1 ring-border/70"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-300",
              BUDGET_STATUS_STYLES[budget.status].bar,
            )}
            style={{ width: `${clampedPercent}%` }}
          />
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3.5 text-[11px] sm:text-xs">
        <div className="min-w-0">
          <dt className="text-muted-foreground">Allocated</dt>
          <dd className="mt-0.5 font-medium break-words text-foreground tabular-nums">
            {formatINRFromCents(budget.allocatedCents)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">Spent</dt>
          <dd className="mt-0.5 font-medium break-words text-foreground tabular-nums">
            {formatINRFromCents(budget.spentCents)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">
            {budget.exceededCents > 0 ? "Overspent" : "Remaining"}
          </dt>
          <dd
            className={cn(
              "mt-0.5 font-medium break-words tabular-nums",
              budget.exceededCents > 0 ? "text-danger" : "text-foreground",
            )}
          >
            {formatINRFromCents(remainingValue)}
          </dd>
        </div>
      </dl>

      {budget.lifecycle === "upcoming" ? (
        <div className="mt-4">
          <Alert variant="info">
            This budget starts on {formatBudgetDateRange(budget.startDate, budget.endDate)}.
            Spending will appear here once the period begins.
          </Alert>
        </div>
      ) : null}

      {budget.status === "exceeded" ? (
        <div className="mt-4">
          <Alert variant="error">
            {budget.exceededCents > 0
              ? `Over budget by ${formatINRFromCents(budget.exceededCents)} at ${formatBudgetPercent(budget.percentUsed)} used.`
              : `Budget limit reached at ${formatBudgetPercent(budget.percentUsed)} used. Any further qualifying expense will exceed it.`}
          </Alert>
        </div>
      ) : null}
    </article>
  );
}
