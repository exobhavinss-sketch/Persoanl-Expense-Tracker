import type { Metadata } from "next";
import { AnalyticsPageView } from "@/components/analytics/analytics-page-view";
import { getCurrentProfile, requireUser } from "@/lib/auth/server";
import { getTodayInTimeZone } from "@/lib/budgets/dates";
import { getAnalyticsPageData } from "@/lib/analytics/queries";
import { parseAnalyticsQuery } from "@/lib/analytics/validation";
import type { SearchParamsRecord } from "@/lib/transactions/filters";

export const metadata: Metadata = {
  title: "Analytics",
};

export const instant = false;

type AnalyticsPageProps = {
  searchParams: Promise<SearchParamsRecord>;
};

export default async function AnalyticsPage({
  searchParams,
}: AnalyticsPageProps) {
  const user = await requireUser();
  const profile = await getCurrentProfile();
  const params = await searchParams;

  const today = getTodayInTimeZone(profile?.timezone);
  const query = parseAnalyticsQuery(params, today);
  const grainExplicit =
    typeof params.grain === "string" && params.grain.trim().length > 0;

  const result = await getAnalyticsPageData(user.id, query, profile?.timezone, {
    grainExplicit,
  });

  return <AnalyticsPageView result={result} />;
}
