import { forwardRef, type SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, invalid = false, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          "flex h-11 w-full appearance-none rounded-xl border bg-surface pr-9 pl-3.5 text-[15px] text-foreground shadow-[0_1px_2px_rgba(12,21,18,0.03)] transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-60",
          invalid
            ? "border-danger/55 focus:border-danger focus:ring-4 focus:ring-danger/10"
            : "border-border hover:border-[#c5d2ca] focus:border-accent focus:ring-4 focus:ring-accent/10",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
    </div>
  ),
);

Select.displayName = "Select";
