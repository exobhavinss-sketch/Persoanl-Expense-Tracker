import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type {
  AnalyticsCategoryRow,
  AnalyticsPaymentMethodRow,
  AnalyticsTransactionRow,
} from "./types";

export type SyntheticFixturePayload = Readonly<{
  transactions: AnalyticsTransactionRow[];
  categories: AnalyticsCategoryRow[];
  paymentMethods: AnalyticsPaymentMethodRow[];
}>;

function isValidTransactionRow(row: unknown): row is AnalyticsTransactionRow {
  if (!row || typeof row !== "object") {
    return false;
  }
  const r = row as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    (r.transaction_type === "income" || r.transaction_type === "expense") &&
    typeof r.transaction_date === "string" &&
    (typeof r.amount === "string" || typeof r.amount === "number")
  );
}

function isValidNamedRow(row: unknown): boolean {
  if (!row || typeof row !== "object") {
    return false;
  }
  const r = row as Record<string, unknown>;
  return typeof r.id === "string" && typeof r.name === "string";
}

/**
 * Isolated test-only data provider.
 * Disabled in normal development, CI, Vercel, and production environments
 * unless explicit server-side test environment variables are configured. URL
 * query parameters can never enable this provider, and callers still enforce
 * server-side authentication first.
 */
export function loadIsolatedSyntheticFixture(): SyntheticFixturePayload | null {
  if (
    process.env.ANALYTICS_ISOLATED_SYNTHETIC_TEST !== "1" ||
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.CI)
  ) {
    return null;
  }

  const rawPath = process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE?.trim();

  if (
    !rawPath ||
    rawPath.includes("\0") ||
    rawPath.split(/[/\\]/).includes("..")
  ) {
    return null;
  }

  const resolvedPath = path.resolve(rawPath);
  if (!resolvedPath.toLowerCase().endsWith(".json")) {
    return null;
  }

  try {
    const stats = statSync(resolvedPath);
    if (!stats.isFile()) {
      return null;
    }

    const raw = readFileSync(resolvedPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<SyntheticFixturePayload>;

    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.categories) ||
      !Array.isArray(parsed.paymentMethods) ||
      !parsed.transactions.every(isValidTransactionRow) ||
      !parsed.categories.every(isValidNamedRow) ||
      !parsed.paymentMethods.every(isValidNamedRow)
    ) {
      return null;
    }

    return {
      transactions: parsed.transactions,
      categories: parsed.categories,
      paymentMethods: parsed.paymentMethods,
    };
  } catch {
    return null;
  }
}
