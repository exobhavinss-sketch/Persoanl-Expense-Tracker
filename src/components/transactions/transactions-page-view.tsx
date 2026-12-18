import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { buttonStyles } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/server";
import {
  hasNarrowingFilters,
  hasResettableQuery,
  parseTransactionFilters,
  type SearchParamsRecord,
} from "@/lib/transactions/filters";
import { getTransactionLedger } from "@/lib/transactions/queries";
import type { TransactionType } from "@/lib/transactions/types";
import { AddTransactionButton } from "./add-transaction-button";
import { TransactionFiltersForm } from "./transaction-filters";
import { TransactionList } from "./transaction-list";

type TransactionsPageViewProps = {
  basePath: "/transactions" | "/income" | "/expenses";
  forcedType?: TransactionType;
  eyebrow: string;
  title: string;
  description: string;
  searchParams: SearchParamsRecord;
};

export async function TransactionsPageView({
  basePath,
  forcedType,
  eyebrow,
  title,
  description,
  searchParams,
}: TransactionsPageViewProps) {
  const user = await requireUser();
  const filters = parseTransactionFilters(searchParams, forcedType);
  const ledger = await getTransactionLedger(user.id, filters, forcedType);

  const defaultFormType: TransactionType =
    forcedType ?? (filters.type || "expense");
  const addLabel =
    forcedType === "income"
      ? "Add income"
      : forcedType === "expense"
        ? "Add expense"
        : "Add transaction";

  if (!ledger.ok) {
    return (
      <>
        <PageHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
        />
        <div className="space-y-4">
          <Alert variant="error">{ledger.error}</Alert>
          <div>
            <Link
              href={basePath}
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              Try again
            </Link>
          </div>
        </div>
      </>
    );
  }

  const {
    items,
    total,
    page,
    totalPages,
    categories,
    paymentMethods,
  } = ledger.data;

  const narrowingFilters = hasNarrowingFilters(filters, forcedType);
  const resettable = hasResettableQuery(filters, forcedType);

  const emptyTitle =
    forcedType === "income"
      ? "No income recorded yet"
      : forcedType === "expense"
        ? "No expenses recorded yet"
        : "No transactions yet";

  const emptyDescription =
    forcedType === "income"
      ? "Add your first income entry to start tracking your earnings."
      : forcedType === "expense"
        ? "Add your first expense to start tracking where your money goes."
        : "Add your first transaction to start building your ledger.";

  const heading =
    forcedType === "income"
      ? "Income history"
      : forcedType === "expense"
        ? "Expense history"
        : "Transaction history";

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        actions={
          <AddTransactionButton
            categories={categories}
            paymentMethods={paymentMethods}
            defaultType={defaultFormType}
            label={addLabel}
          />
        }
      />

      <div className="space-y-4">
        <TransactionFiltersForm
          key={JSON.stringify(filters)}
          basePath={basePath}
          filters={filters}
          categories={categories}
          paymentMethods={paymentMethods}
          forcedType={forcedType}
          hasReset={resettable}
        />

        <TransactionList
          items={items}
          categories={categories}
          paymentMethods={paymentMethods}
          basePath={basePath}
          forcedType={forcedType}
          filters={filters}
          total={total}
          page={page}
          totalPages={totalPages}
          hasNarrowingFilters={narrowingFilters}
          heading={heading}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          emptyAction={
            <AddTransactionButton
              categories={categories}
              paymentMethods={paymentMethods}
              defaultType={defaultFormType}
              label={addLabel}
              size="sm"
            />
          }
        />
      </div>
    </>
  );
}
