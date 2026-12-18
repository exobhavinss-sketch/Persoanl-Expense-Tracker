import type { Metadata } from "next";
import { TransactionsPageView } from "@/components/transactions/transactions-page-view";

export const metadata: Metadata = {
  title: "Transactions",
};

export const instant = false;

type TransactionsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TransactionsPage({
  searchParams,
}: TransactionsPageProps) {
  const resolvedSearchParams = await searchParams;

  return (
    <TransactionsPageView
      basePath="/transactions"
      eyebrow="Workspace"
      title="Transactions"
      description="Review every income and expense in one private ledger, with search, filters, sorting, and full edit control."
      searchParams={resolvedSearchParams}
    />
  );
}
