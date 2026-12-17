import { Wallet } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type BrandMarkProps = {
  className?: string;
  inverted?: boolean;
};

export function BrandMark({ className, inverted = false }: BrandMarkProps) {
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-xl shadow-sm",
        inverted
          ? "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/25"
          : "bg-accent text-white",
        className,
      )}
      aria-hidden="true"
    >
      <Wallet className="size-[18px]" strokeWidth={2.1} />
    </span>
  );
}
