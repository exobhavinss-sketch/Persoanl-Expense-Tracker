import type { Metadata } from "next";
import { TransactionsPageView } from "@/components/transactions/transactions-page-view";

export const metadata: Metadata = {
  title: "Income",
};

export const instant = false;

type IncomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function IncomePage({ searchParams }: IncomePageProps) {
  const resolvedSearchParams = await searchParams;

  return (
    <TransactionsPageView
      basePath="/income"
      forcedType="income"
      eyebrow="Workspace"
      title="Income"
      description="Track salary, side income, and deposits. Every income entry is listed here and rolls into your dashboard totals."
      searchParams={resolvedSearchParams}
    />
  );
}
