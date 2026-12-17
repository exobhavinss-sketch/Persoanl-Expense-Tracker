import type { Metadata } from "next";
import { TrendingDown } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Expenses",
};

export const instant = false;

export default async function ExpensesPage() {
  await requireUser();

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Expenses"
        description="Understand where your money goes, category by category, with receipts close at hand."
      />
      <ModulePlaceholder
        icon={TrendingDown}
        title="Expense tracking"
        description="A private home for spending records, categories, and receipts."
        detail="Expense entry, categories, and receipt attachments will arrive in a later phase. This page intentionally shows no generated spending data."
      />
    </>
  );
}
