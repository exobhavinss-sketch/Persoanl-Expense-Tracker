import type { Metadata } from "next";
import { TransactionsPageView } from "@/components/transactions/transactions-page-view";

export const metadata: Metadata = {
  title: "Expenses",
};

export const instant = false;

type ExpensesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ExpensesPage({
  searchParams,
}: ExpensesPageProps) {
  const resolvedSearchParams = await searchParams;

  return (
    <TransactionsPageView
      basePath="/expenses"
      forcedType="expense"
      eyebrow="Workspace"
      title="Expenses"
      description="Understand where your money goes, category by category, with Needs/Wants classification for every expense."
      searchParams={resolvedSearchParams}
    />
  );
}
