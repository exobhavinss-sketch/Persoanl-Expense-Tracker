import { z } from "zod";
import { isValidIsoDateString } from "@/lib/budgets/dates";
import type { SearchParamsRecord } from "@/lib/transactions/filters";
import {
  MAX_ANALYTICS_DATE,
  MIN_ANALYTICS_DATE,
  getDefaultGrainForPreset,
  resolvePresetRange,
} from "./dates";
import {
  ANALYTICS_EXPORT_FORMATS,
  ANALYTICS_EXPORT_SECTIONS,
  ANALYTICS_GRAINS,
  ANALYTICS_PRESETS,
  type AnalyticsExportFormat,
  type AnalyticsExportSection,
  type AnalyticsGrain,
  type AnalyticsPreset,
  type AnalyticsQueryState,
} from "./types";

function readSingle(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isValidIsoDateString)
  .refine(
    (value) => value >= MIN_ANALYTICS_DATE && value <= MAX_ANALYTICS_DATE,
  );

export function isValidAnalyticsDate(value: string): boolean {
  return isoDateSchema.safeParse(value).success;
}

export function parseAnalyticsPreset(value: string): AnalyticsPreset {
  return (ANALYTICS_PRESETS as readonly string[]).includes(value)
    ? (value as AnalyticsPreset)
    : "this_month";
}

export function parseAnalyticsGrain(
  value: string,
  fallback: AnalyticsGrain,
): AnalyticsGrain {
  return (ANALYTICS_GRAINS as readonly string[]).includes(value)
    ? (value as AnalyticsGrain)
    : fallback;
}

export function parseAnalyticsCategoryKey(value: string): string | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  if (trimmed === "__uncategorized__") {
    return trimmed;
  }

  return z.uuid().safeParse(trimmed).success ? trimmed : null;
}

export function parseAnalyticsQuery(
  searchParams: SearchParamsRecord,
  today: string,
): AnalyticsQueryState {
  const rawPreset = readSingle(searchParams.preset).trim();
  const rawFrom = readSingle(searchParams.from).trim();
  const rawTo = readSingle(searchParams.to).trim();

  let preset = parseAnalyticsPreset(rawPreset);
  let from = "";
  let to = "";

  if (preset === "custom") {
    if (
      isValidAnalyticsDate(rawFrom) &&
      isValidAnalyticsDate(rawTo) &&
      rawFrom <= rawTo
    ) {
      from = rawFrom;
      to = rawTo;
    } else {
      preset = "this_month";
    }
  }

  const resolved = resolvePresetRange(preset, today, from, to);

  if (preset !== "custom") {
    from = resolved.startDate;
    to = resolved.endDate;
  }

  const defaultGrain = getDefaultGrainForPreset(preset, resolved);
  const grain = parseAnalyticsGrain(
    readSingle(searchParams.grain).trim(),
    defaultGrain,
  );

  const selectedCategoryKey = parseAnalyticsCategoryKey(
    readSingle(searchParams.category),
  );

  return {
    preset,
    from,
    to,
    grain,
    selectedCategoryKey,
  };
}

export function buildAnalyticsHref(
  query: Partial<AnalyticsQueryState>,
  basePath: string = "/analytics",
): string {
  const params = new URLSearchParams();

  if (query.preset && query.preset !== "this_month") {
    params.set("preset", query.preset);
  }

  if (query.preset === "custom" && query.from && query.to) {
    params.set("from", query.from);
    params.set("to", query.to);
  }

  if (query.grain) {
    params.set("grain", query.grain);
  }

  if (query.selectedCategoryKey) {
    params.set("category", query.selectedCategoryKey);
  }

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function parseExportParams(params: URLSearchParams): {
  ok: true;
  format: AnalyticsExportFormat;
  section: AnalyticsExportSection;
} | {
  ok: false;
  error: string;
} {
  const rawFormat = (params.get("format") ?? "csv").trim().toLowerCase();
  const rawSection = (params.get("section") ?? "overview").trim().toLowerCase();

  if (!(ANALYTICS_EXPORT_FORMATS as readonly string[]).includes(rawFormat)) {
    return { ok: false, error: "Unsupported export format." };
  }

  if (!(ANALYTICS_EXPORT_SECTIONS as readonly string[]).includes(rawSection)) {
    return { ok: false, error: "Unsupported export section." };
  }

  return {
    ok: true,
    format: rawFormat as AnalyticsExportFormat,
    section: rawSection as AnalyticsExportSection,
  };
}
