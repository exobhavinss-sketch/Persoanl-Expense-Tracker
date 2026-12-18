import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth/server";
import { getTodayInTimeZone } from "@/lib/budgets/dates";
import { buildAnalyticsExport } from "@/lib/analytics/export";
import { getAnalyticsPageData } from "@/lib/analytics/queries";
import {
  parseAnalyticsQuery,
  parseExportParams,
} from "@/lib/analytics/validation";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  "X-Content-Type-Options": "nosniff",
} as const;

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const { searchParams } = request.nextUrl;
  const exportParams = parseExportParams(searchParams);

  if (!exportParams.ok) {
    return NextResponse.json(
      { error: exportParams.error },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const profile = await getCurrentProfile();
  const today = getTodayInTimeZone(profile?.timezone);

  const record: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    record[key] = value;
  });

  const query = parseAnalyticsQuery(record, today);
  const result = await getAnalyticsPageData(user.id, query, profile?.timezone, {
    grainExplicit: Boolean(searchParams.get("grain")),
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const payload = buildAnalyticsExport(result.data, exportParams.section);

  if (exportParams.format === "json") {
    return new NextResponse(JSON.stringify(payload.json, null, 2), {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${payload.filenameBase}.json"`,
      },
    });
  }

  return new NextResponse(payload.csv, {
    status: 200,
    headers: {
      ...NO_STORE_HEADERS,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${payload.filenameBase}.csv"`,
    },
  });
}
