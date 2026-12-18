import Link from "next/link";
import { ArrowRight, PiggyBank } from "lucide-react";
import { formatBudgetPercent } from "@/lib/budgets/format";
import type { DashboardBudgetSnapshot } from "@/lib/budgets/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import type { DataResult } from "@/lib/transactions/types";
import { cn } from "@/lib/utils/cn";

const CARD_CLASS =
  "group flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)]";

function CardHeader({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xs font-medium text-muted-foreground">{label}</h2>
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-muted-foreground transition-colors group-hover:bg-accent-soft group-hover:text-accent-strong">
        <PiggyBank className="size-4" strokeWidth={1.9} aria-hidden="true" />
      </span>
    </div>
  );
}

export function BudgetSummaryCard({
  result,
}: {
  result: DataResult<DashboardBudgetSnapshot>;
}) {
  if (!result.ok) {
    return (
      <article className={CARD_CLASS} aria-label="Monthly budget">
        <CardHeader label="Monthly budget" />
        <p className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-muted-foreground">
          <span aria-hidden="true">—</span>
          <span className="sr-only">Budget summary unavailable</span>
        </p>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground/80">
          Budget summary is unavailable right now. Use the Budgets page to try
          again.
        </p>
      </article>
    );
  }

  const { summary, summaryPeriod, highestSpendingCategory } = result.data;

  if (!summary) {
    return (
      <Link
        href="/budgets"
        title="View budgets"
        className={cn(
          CARD_CLASS,
          "transition-colors hover:border-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35",
        )}
      >
        <CardHeader label="Monthly budget" />
        <p className="mt-3 text-[22px] leading-tight font-semibold tracking-[-0.03em] text-foreground">
          Not set
        </p>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground/85">
          Set a monthly or weekly limit to track spending progress.
        </p>
        <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-accent-strong">
          Create budget
          <ArrowRight
            className="size-3 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </Link>
    );
  }

  const periodLabel =
    summaryPeriod === "weekly" ? "Weekly budget" : "Monthly budget";
  const isOver = summary.remainingCents < 0;
  const remainingText = isOver
    ? `${formatINRFromCents(Math.abs(summary.remainingCents))} over`
    : formatINRFromCents(summary.remainingCents);

  return (
    <Link
      href="/budgets"
      title="View budgets"
      className={cn(
        CARD_CLASS,
        "transition-colors hover:border-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35",
      )}
    >
      <CardHeader label={periodLabel} />
      <p
        className={cn(
          "mt-3 text-[21px] leading-tight font-semibold tracking-[-0.03em] break-words tabular-nums",
          isOver ? "text-danger" : "text-foreground",
        )}
      >
        {remainingText}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-muted-foreground/85">
        Spent {formatINRFromCents(summary.totalSpentCents)} of{" "}
        {formatINRFromCents(summary.totalAllocatedCents)} ·{" "}
        {formatBudgetPercent(summary.percentUsed)} used
      </p>
      <p className="mt-0.5 truncate text-[11px] leading-5 text-muted-foreground/85">
        {highestSpendingCategory
          ? `Top category this month: ${highestSpendingCategory.name} · ${formatINRFromCents(highestSpendingCategory.spentCents)}`
          : "No expenses recorded this month yet."}
      </p>
      <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-accent-strong">
        View budgets
        <ArrowRight
          className="size-3 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}
