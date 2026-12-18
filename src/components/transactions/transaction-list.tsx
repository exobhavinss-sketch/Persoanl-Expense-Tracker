import type { ReactNode } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
  Search,
} from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import {
  buildTransactionsHref,
  TRANSACTIONS_PAGE_SIZE,
  type TransactionFilters,
} from "@/lib/transactions/filters";
import { formatTransactionDate } from "@/lib/transactions/format";
import {
  getTransactionTitle,
  type CategoryOption,
  type PaymentMethodOption,
  type TransactionItem,
  type TransactionType,
} from "@/lib/transactions/types";
import { DeleteTransactionButton } from "./delete-transaction-button";
import { EditTransactionButton } from "./edit-transaction-button";
import {
  getCategoryIcon,
  SpendingBadge,
  TransactionAmount,
  TypeBadge,
} from "./transaction-presentation";

type TransactionListProps = {
  items: TransactionItem[];
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
  basePath: string;
  forcedType?: TransactionType;
  filters: TransactionFilters;
  total: number;
  page: number;
  totalPages: number;
  hasNarrowingFilters: boolean;
  heading: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: ReactNode;
};

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof ReceiptText;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface-muted text-muted-foreground ring-1 ring-border">
        <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold tracking-[-0.015em] text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function TransactionList({
  items,
  categories,
  paymentMethods,
  basePath,
  forcedType,
  filters,
  total,
  page,
  totalPages,
  hasNarrowingFilters,
  heading,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: TransactionListProps) {
  const isOutOfRangePage = items.length === 0 && total > 0 && page > 1;

  const startIndex =
    items.length > 0 ? (page - 1) * TRANSACTIONS_PAGE_SIZE + 1 : 0;
  const endIndex =
    items.length > 0
      ? (page - 1) * TRANSACTIONS_PAGE_SIZE + items.length
      : 0;

  const summaryText =
    total === 0
      ? "No transactions to show"
      : `${total} transaction${total === 1 ? "" : "s"} found`;

  const previousHref = buildTransactionsHref(basePath, filters, {
    forcedType,
    page: Math.max(1, page - 1),
  });
  const nextHref = buildTransactionsHref(basePath, filters, {
    forcedType,
    page: Math.min(totalPages, page + 1),
  });

  return (
    <section
      aria-label={heading}
      className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(12,21,18,0.04)]"
    >
      <div className="flex flex-col gap-1 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
            {heading}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground" aria-live="polite">
            {hasNarrowingFilters
              ? `${summaryText} with the current filters`
              : summaryText}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        isOutOfRangePage ? (
          <EmptyState
            icon={ReceiptText}
            title="No transactions on this page"
            description={`You have ${total} transaction${total === 1 ? "" : "s"} in total, but this page is past the end of the ledger.`}
            action={
              <Link
                href={buildTransactionsHref(basePath, filters, {
                  forcedType,
                  page: totalPages,
                })}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                Go to last page
              </Link>
            }
          />
        ) : hasNarrowingFilters ? (
          <EmptyState
            icon={Search}
            title="No transactions match your filters"
            description="Try adjusting or clearing your filters to see more of your ledger."
            action={
              <Link
                href={basePath}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                Clear filters
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={ReceiptText}
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
          />
        )
      ) : (
        <ul className="divide-y divide-border">
          {items.map((transaction) => {
            const title = getTransactionTitle(transaction);
            const CategoryIcon = getCategoryIcon(transaction.categoryIcon);

            return (
              <li key={transaction.id} className="px-4 py-4 sm:px-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl ring-1",
                        transaction.type === "income"
                          ? "bg-accent-soft text-accent-strong ring-accent/15"
                          : "bg-surface-muted text-foreground ring-border",
                      )}
                    >
                      <CategoryIcon
                        className="size-[18px]"
                        strokeWidth={1.9}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-medium break-words text-foreground">
                          {title}
                        </h3>
                        <TypeBadge type={transaction.type} />
                        {transaction.type === "expense" ? (
                          <SpendingBadge
                            spendingType={transaction.spendingType}
                          />
                        ) : null}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span>{transaction.categoryName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{transaction.paymentMethodName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          {formatTransactionDate(transaction.date)}
                        </span>
                      </p>
                      {transaction.description ? (
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground/90">
                          {transaction.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pl-[52px] sm:justify-end sm:pl-0">
                    <TransactionAmount
                      type={transaction.type}
                      amountCents={transaction.amountCents}
                      className="text-sm sm:text-[15px]"
                    />
                    <div className="flex items-center gap-1">
                      <EditTransactionButton
                        transaction={transaction}
                        categories={categories}
                        paymentMethods={paymentMethods}
                      />
                      <DeleteTransactionButton transaction={transaction} />
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {items.length > 0 ? (
        <div className="flex flex-col gap-3 border-t border-border bg-surface-muted/40 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-muted-foreground">
            Showing{" "}
            <span className="font-medium text-foreground">
              {startIndex}–{endIndex}
            </span>{" "}
            of{" "}
            <span className="font-medium text-foreground">{total}</span>{" "}
            {total === 1 ? "transaction" : "transactions"}
          </p>

          {totalPages > 1 ? (
            <nav
              aria-label="Transaction pages"
              className="flex items-center gap-2"
            >
              {page > 1 ? (
                <Link
                  href={previousHref}
                  aria-label="Previous page"
                  className={buttonStyles({
                    variant: "secondary",
                    size: "sm",
                  })}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Previous
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className={buttonStyles({
                    variant: "secondary",
                    size: "sm",
                    className: "pointer-events-none opacity-50",
                  })}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Previous
                </span>
              )}
              <span className="px-1 text-xs font-medium text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              {page < totalPages ? (
                <Link
                  href={nextHref}
                  aria-label="Next page"
                  className={buttonStyles({
                    variant: "secondary",
                    size: "sm",
                  })}
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className={buttonStyles({
                    variant: "secondary",
                    size: "sm",
                    className: "pointer-events-none opacity-50",
                  })}
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </span>
              )}
            </nav>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
