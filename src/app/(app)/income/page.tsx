import type { Metadata } from "next";
import { TrendingUp } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Income",
};

export const instant = false;

export default async function IncomePage() {
  await requireUser();

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Income"
        description="Track salary, side income, and recurring deposits with a reliable monthly view."
      />
      <ModulePlaceholder
        icon={TrendingUp}
        title="Income tracking"
        description="Your protected income workspace is ready for real records."
        detail="Income sources, recurring schedules, and monthly totals will be added in a later phase. No placeholder amounts are displayed."
      />
    </>
  );
}
