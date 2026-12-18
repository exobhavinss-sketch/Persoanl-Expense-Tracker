import { createElement, type ReactNode } from "react";
import { ChartPie, Minus, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { getCategoryIcon } from "@/components/transactions/transaction-presentation";
import type { ComparisonPolarity } from "@/lib/analytics/types";
import { cn } from "@/lib/utils/cn";

export const ANALYTICS_CHART_COLORS = {
  income: "#0f9f6e",
  expense: "#0f172a",
  expenseSoft: "#64748b",
  savings: "#0b7c55",
  need: "#0f9f6e",
  want: "#d97706",
  unclassified: "#94a3b8",
  danger: "#b42318",
  grid: "#e8eeea",
  axis: "#5d6b65",
  label: "#0c1512",
} as const;

export const ANALYTICS_TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid #dfe7e2",
  background: "#ffffff",
  boxShadow: "0 12px 32px rgba(12,21,18,0.14)",
  fontSize: "12px",
} as const;

export const ANALYTICS_TOOLTIP_LABEL_STYLE = {
  color: ANALYTICS_CHART_COLORS.label,
  fontWeight: 600,
} as const;

export const ANALYTICS_TOOLTIP_ITEM_STYLE = {
  color: ANALYTICS_CHART_COLORS.axis,
} as const;

export function CategoryIconGlyph({
  iconKey,
  className,
}: {
  iconKey: string | null;
  className?: string;
}) {
  return createElement(getCategoryIcon(iconKey), {
    className,
    strokeWidth: 1.9,
    "aria-hidden": true,
  });
}

export function AnalyticsSectionCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5",
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 max-w-3xl text-xs leading-5 text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function EmptyAnalyticsBlock({
  icon: Icon = ChartPie,
  title,
  description,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-8 text-center",
        className,
      )}
    >
      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-surface text-muted-foreground ring-1 ring-border">
        <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

export function TrendPill({
  label,
  polarity,
  direction = "flat",
}: {
  label: string;
  polarity: ComparisonPolarity;
  direction?: "up" | "down" | "flat";
}) {
  const Icon =
    direction === "up" ? TrendingUp : direction === "down" ? TrendingDown : Minus;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
        polarity === "positive"
          ? "border-accent/20 bg-accent-soft text-accent-strong"
          : polarity === "negative"
            ? "border-danger/20 bg-danger-soft text-danger"
            : "border-border bg-surface-muted text-muted-foreground",
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {label}
    </span>
  );
}
