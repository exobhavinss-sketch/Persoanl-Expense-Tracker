import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  Car,
  CircleDollarSign,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Laptop,
  ReceiptText,
  Shapes,
  ShoppingBag,
  ShoppingCart,
  Tag,
  User,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import {
  formatINRFromCents,
  SPENDING_TYPE_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/transactions/format";
import type {
  SpendingType,
  TransactionType,
} from "@/lib/transactions/types";

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  car: Car,
  "shopping-bag": ShoppingBag,
  "graduation-cap": GraduationCap,
  film: Film,
  laptop: Laptop,
  "heart-pulse": HeartPulse,
  "receipt-text": ReceiptText,
  "shopping-cart": ShoppingCart,
  user: User,
  shapes: Shapes,
  briefcase: Briefcase,
  "building-2": Building2,
  wallet: Wallet,
  gift: Gift,
  "circle-dollar-sign": CircleDollarSign,
};

export function getCategoryIcon(
  iconKey: string | null | undefined,
): LucideIcon {
  if (!iconKey) {
    return Tag;
  }

  return CATEGORY_ICON_MAP[iconKey] ?? Tag;
}

export function TransactionTypeIcon({
  type,
  className,
}: {
  type: TransactionType;
  className?: string;
}) {
  const Icon = type === "income" ? ArrowDownLeft : ArrowUpRight;

  return (
    <Icon className={className} strokeWidth={2} aria-hidden="true" />
  );
}

export function TypeBadge({ type }: { type: TransactionType }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        type === "income"
          ? "bg-accent-soft text-accent-strong"
          : "bg-danger-soft text-danger",
      )}
    >
      <TransactionTypeIcon type={type} className="size-3" />
      {TRANSACTION_TYPE_LABELS[type]}
    </span>
  );
}

export function SpendingBadge({
  spendingType,
}: {
  spendingType: SpendingType | null;
}) {
  if (!spendingType) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        spendingType === "need"
          ? "border-accent/15 bg-accent-soft/70 text-accent-strong"
          : "border-border bg-surface-muted text-muted-foreground",
      )}
    >
      {SPENDING_TYPE_LABELS[spendingType]}
    </span>
  );
}

export function TransactionAmount({
  type,
  amountCents,
  className,
}: {
  type: TransactionType;
  amountCents: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "font-semibold tabular-nums whitespace-nowrap",
        type === "income" ? "text-accent-strong" : "text-foreground",
        className,
      )}
    >
      <span aria-hidden="true">{type === "income" ? "+" : "−"}</span>
      <span className="sr-only">
        {type === "income" ? "Income " : "Expense "}
      </span>
      {formatINRFromCents(amountCents)}
    </span>
  );
}
