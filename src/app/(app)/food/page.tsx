import type { Metadata } from "next";
import { UtensilsCrossed } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Food",
};

export const instant = false;

export default async function FoodPage() {
  await requireUser();

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Food"
        description="A focused view of meals, groceries, and dining out."
      />
      <ModulePlaceholder
        icon={UtensilsCrossed}
        title="Food spending"
        description="A dedicated place for food-related spending once records exist."
        detail="Food and dining summaries will be added in a later phase. No sample meal records are displayed."
      />
    </>
  );
}
