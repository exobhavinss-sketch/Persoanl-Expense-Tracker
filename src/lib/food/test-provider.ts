import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { BudgetDbRow } from "@/lib/budgets/calculations";
import type { PaymentMethodOption } from "@/lib/transactions/types";
import type {
  FoodCategoryRecord,
  FoodDetailsDbRow,
  FoodTransactionDbRow,
} from "./types";

export type FoodSyntheticFixturePayload = Readonly<{
  transactions: FoodTransactionDbRow[];
  foodDetails: FoodDetailsDbRow[];
  categories: Array<{
    id: string;
    name: string;
    icon: string | null;
    color: string | null;
    is_food_category: boolean;
  }>;
  paymentMethods: PaymentMethodOption[];
  budgets?: BudgetDbRow[];
}>;

function isValidString(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

/**
 * Isolated test-only data provider for Phase 9 populated UI testing.
 * Strictly disabled in production, Vercel, CI, and normal development unless
 * both explicit server-side test environment variables are provided.
 */
export function loadIsolatedFoodSyntheticFixture(): FoodSyntheticFixturePayload | null {
  if (
    process.env.FOOD_ISOLATED_SYNTHETIC_TEST !== "1" ||
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.CI)
  ) {
    return null;
  }

  const rawPath = process.env.FOOD_SYNTHETIC_FIXTURE_FILE?.trim();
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
    const parsed = JSON.parse(raw) as Partial<FoodSyntheticFixturePayload>;

    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.foodDetails) ||
      !Array.isArray(parsed.categories) ||
      !Array.isArray(parsed.paymentMethods)
    ) {
      return null;
    }

    const validTx = parsed.transactions.every(
      (t) =>
        t &&
        typeof t === "object" &&
        isValidString(t.id) &&
        isValidString(t.transaction_date),
    );
    const validDetails = parsed.foodDetails.every(
      (d) =>
        d &&
        typeof d === "object" &&
        isValidString(d.id) &&
        isValidString(d.transaction_id) &&
        isValidString(d.food_category),
    );

    if (!validTx || !validDetails) {
      return null;
    }

    return {
      transactions: parsed.transactions,
      foodDetails: parsed.foodDetails,
      categories: parsed.categories,
      paymentMethods: parsed.paymentMethods,
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    };
  } catch {
    return null;
  }
}

export function mapRawFoodCategories(
  rows: readonly {
    id: string;
    name: string;
    icon: string | null;
    color: string | null;
    is_food_category: boolean;
  }[],
): FoodCategoryRecord[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    isFoodCategory:
      Boolean(row.is_food_category) ||
      ["food", "groceries", "food & dining"].includes(
        row.name.trim().toLowerCase(),
      ),
  }));
}
