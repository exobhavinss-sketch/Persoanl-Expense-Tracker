import type { Metadata } from "next";
import { PiggyBank } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Budgets",
};

export const instant = false;

export default async function BudgetsPage() {
  await requireUser();

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Budgets"
        description="Set monthly limits and follow progress toward your financial goals."
      />
      <ModulePlaceholder
        icon={PiggyBank}
        title="Budget planning"
        description="Your protected budget workspace is ready for planning tools."
        detail="Category budgets, progress tracking, and alerts will be built in a later phase. Nothing is being tracked yet."
      />
    </>
  );
}
