import { createElement, type ReactNode } from "react";
import { Wallet } from "lucide-react";
import { getCategoryIcon } from "@/components/transactions/transaction-presentation";
import { BUDGET_STATUS_LABELS } from "@/lib/budgets/format";
import type { BudgetStatus } from "@/lib/budgets/types";
import { cn } from "@/lib/utils/cn";

export const BUDGET_STATUS_STYLES: Record<
  BudgetStatus,
  Readonly<{ badge: string; bar: string; text: string }>
> = {
  normal: {
    badge: "border-accent/20 bg-accent-soft text-accent-strong",
    bar: "bg-accent",
    text: "text-accent-strong",
  },
  moderate: {
    badge: "border-amber-200 bg-amber-50 text-amber-800",
    bar: "bg-amber-500",
    text: "text-amber-800",
  },
  approaching: {
    badge: "border-orange-200 bg-orange-50 text-orange-800",
    bar: "bg-orange-500",
    text: "text-orange-800",
  },
  exceeded: {
    badge: "border-danger/25 bg-danger-soft text-danger",
    bar: "bg-danger",
    text: "text-danger",
  },
};

export function BudgetStatusBadge({ status }: { status: BudgetStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        BUDGET_STATUS_STYLES[status].badge,
      )}
    >
      {BUDGET_STATUS_LABELS[status]}
    </span>
  );
}

export function BudgetMetaBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        tone === "accent"
          ? "border-accent/20 bg-accent-soft text-accent-strong"
          : "border-border bg-surface-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function BudgetIcon({
  categoryId,
  categoryIcon,
  className,
}: {
  categoryId: string | null;
  categoryIcon: string | null;
  className?: string;
}) {
  if (!categoryId) {
    return <Wallet className={className} strokeWidth={1.9} aria-hidden="true" />;
  }

  // createElement avoids the React compiler lint rule treating a statically
  // resolved icon component as one created during render.
  return createElement(getCategoryIcon(categoryIcon), {
    className,
    strokeWidth: 1.9,
    "aria-hidden": true,
  });
}
