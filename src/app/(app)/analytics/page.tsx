import type { Metadata } from "next";
import { ChartPie } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Analytics",
};

export const instant = false;

export default async function AnalyticsPage() {
  await requireUser();

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Analytics"
        description="See trends and breakdowns across income, spending, and budgets."
      />
      <ModulePlaceholder
        icon={ChartPie}
        title="Financial insights"
        description="A protected analytics workspace for understanding your habits over time."
        detail="Charts and financial insights will be connected in a later phase once real transaction data is available."
      />
    </>
  );
}
