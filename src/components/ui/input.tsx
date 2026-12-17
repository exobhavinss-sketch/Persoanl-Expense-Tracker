import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid = false, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        "flex h-11 w-full rounded-xl border bg-surface px-3.5 text-[15px] text-foreground shadow-[0_1px_2px_rgba(12,21,18,0.03)] transition-colors outline-none placeholder:text-muted-foreground/55 disabled:cursor-not-allowed disabled:opacity-60",
        invalid
          ? "border-danger/55 focus:border-danger focus:ring-4 focus:ring-danger/10"
          : "border-border hover:border-[#c5d2ca] focus:border-accent focus:ring-4 focus:ring-accent/10",
        className,
      )}
      {...props}
    />
  ),
);

Input.displayName = "Input";
