import { AlertCircle, CheckCircle2, Info, Sparkles } from "lucide-react";
import type { FinancialInsight } from "@/lib/analytics/types";
import { cn } from "@/lib/utils/cn";
import { AnalyticsSectionCard, EmptyAnalyticsBlock } from "./analytics-shared";

type FinancialInsightsProps = {
  insights: FinancialInsight[];
};

export function FinancialInsights({ insights }: FinancialInsightsProps) {
  return (
    <AnalyticsSectionCard
      title="Financial Insights"
      description="Deterministic observations derived directly from your recorded transactions and comparison baselines."
    >
      {insights.length === 0 ? (
        <EmptyAnalyticsBlock
          icon={Sparkles}
          title="Not enough data for insights yet"
          description="Record transactions across categories and comparison periods to unlock factual spending and savings observations."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {insights.map((insight) => {
            const Icon =
              insight.tone === "positive"
                ? CheckCircle2
                : insight.tone === "warning"
                  ? AlertCircle
                  : Info;

            return (
              <article
                key={insight.id}
                className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/35 p-4"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg ring-1",
                    insight.tone === "positive"
                      ? "bg-accent-soft text-accent-strong ring-accent/20"
                      : insight.tone === "warning"
                        ? "bg-amber-50 text-amber-800 ring-amber-200"
                        : "bg-surface text-muted-foreground ring-border",
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.9} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    {insight.title}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {insight.description}
                  </p>
                  <p className="mt-2 text-[11px] text-muted-foreground/85">
                    <span className="font-medium text-foreground/80">
                      Period:
                    </span>{" "}
                    {insight.periodLabel} ·{" "}
                    <span className="font-medium text-foreground/80">
                      Basis:
                    </span>{" "}
                    {insight.calculationNote}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AnalyticsSectionCard>
  );
}
