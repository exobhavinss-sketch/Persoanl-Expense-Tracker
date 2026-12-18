import { forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid = false, ...props }, ref) => (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        "flex min-h-[92px] w-full resize-y rounded-xl border bg-surface px-3.5 py-2.5 text-[15px] leading-6 text-foreground shadow-[0_1px_2px_rgba(12,21,18,0.03)] transition-colors outline-none placeholder:text-muted-foreground/55 disabled:cursor-not-allowed disabled:opacity-60",
        invalid
          ? "border-danger/55 focus:border-danger focus:ring-4 focus:ring-danger/10"
          : "border-border hover:border-[#c5d2ca] focus:border-accent focus:ring-4 focus:ring-accent/10",
        className,
      )}
      {...props}
    />
  ),
);

Textarea.displayName = "Textarea";
