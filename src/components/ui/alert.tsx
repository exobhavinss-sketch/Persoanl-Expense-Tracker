import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type AlertProps = {
  variant?: "error" | "success" | "info";
  children: ReactNode;
  className?: string;
};

const VARIANT_STYLES = {
  error: "border-danger/20 bg-danger-soft text-danger",
  success: "border-accent/25 bg-accent-soft text-accent-strong",
  info: "border-border bg-surface-muted text-muted-foreground",
} as const;

export function Alert({ variant = "info", children, className }: AlertProps) {
  const Icon =
    variant === "error"
      ? AlertCircle
      : variant === "success"
        ? CheckCircle2
        : Info;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-5",
        VARIANT_STYLES[variant],
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
