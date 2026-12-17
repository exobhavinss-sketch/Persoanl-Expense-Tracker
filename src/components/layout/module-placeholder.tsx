import type { LucideIcon } from "lucide-react";
import { Construction } from "lucide-react";

type ModulePlaceholderProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  detail: string;
};

export function ModulePlaceholder({
  icon: Icon,
  title,
  description,
  detail,
}: ModulePlaceholderProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(12,21,18,0.04)]">
      <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
        <div className="flex items-start gap-4">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong ring-1 ring-accent/15">
            <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
              {title}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-6 text-muted-foreground">
              {description}
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent-strong">
          <Construction className="size-3.5" aria-hidden="true" />
          Later phase
        </span>
      </div>

      <div className="border-t border-border bg-surface-muted/50 px-6 py-8 text-center sm:px-8">
        <p className="mx-auto max-w-lg text-sm leading-6 text-muted-foreground">
          {detail}
        </p>
      </div>
    </section>
  );
}
