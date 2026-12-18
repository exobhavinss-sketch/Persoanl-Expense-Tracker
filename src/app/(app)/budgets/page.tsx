import type { Metadata } from "next";
import { BudgetsPageView } from "@/components/budgets/budgets-page-view";
import { getCurrentProfile, requireUser } from "@/lib/auth/server";
import { getBudgetsPageData } from "@/lib/budgets/queries";

export const metadata: Metadata = {
  title: "Budgets",
};

export const instant = false;

export default async function BudgetsPage() {
  const user = await requireUser();
  const profile = await getCurrentProfile();
  const result = await getBudgetsPageData(user.id, profile?.timezone);

  return <BudgetsPageView result={result} />;
}
