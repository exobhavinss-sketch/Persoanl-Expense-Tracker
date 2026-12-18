import type { Metadata } from "next";
import { FoodPageView } from "@/components/food/food-page-view";
import { getTodayInTimeZone } from "@/lib/budgets/dates";
import { getCurrentProfile, requireUser } from "@/lib/auth/server";
import { getFoodPageData } from "@/lib/food/queries";
import { parseFoodFilters } from "@/lib/food/validation";
import type { SearchParamsRecord } from "@/lib/transactions/filters";

export const metadata: Metadata = {
  title: "Food & Dining",
};

export const instant = false;

type FoodPageProps = {
  searchParams: Promise<SearchParamsRecord>;
};

export default async function FoodPage({ searchParams }: FoodPageProps) {
  const user = await requireUser();
  const profile = await getCurrentProfile();
  const params = await searchParams;

  const today = getTodayInTimeZone(profile?.timezone);
  const filters = parseFoodFilters(params, today);
  const result = await getFoodPageData(user.id, filters, profile?.timezone);

  return <FoodPageView result={result} />;
}
