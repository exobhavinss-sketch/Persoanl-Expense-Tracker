import {
  calculateBudgetItem,
  type BudgetCategoryLookup,
  type BudgetDbRow,
} from "@/lib/budgets/calculations";
import {
  DEFAULT_TIMEZONE,
  getMonthRange,
  getTodayInTimeZone,
  getWeekStart,
  isValidIsoDateString,
} from "@/lib/budgets/dates";
import type {
  BudgetCategoryOption,
  BudgetItem,
  ExpenseTransactionRow,
} from "@/lib/budgets/types";
import { createClient } from "@/lib/supabase/server";
import type { DataResult, PaymentMethodOption } from "@/lib/transactions/types";
import { assembleFoodReport, joinFoodExpenseItems } from "./calculations";
import { loadIsolatedFoodSyntheticFixture, mapRawFoodCategories } from "./test-provider";
import type {
  FoodBudgetOverview,
  FoodCategoryRecord,
  FoodDetailsDbRow,
  FoodFilterState,
  FoodPageData,
  FoodTransactionDbRow,
} from "./types";
import { getPreviousMonthRangeIso, resolveFoodDateRange } from "./validation";

const PAGE_BATCH_SIZE = 1000;

export const FOOD_LOAD_ERROR =
  "We couldn't load your food & dining expenses right now. Please try again.";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type RawCategoryRow = {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  is_food_category: boolean;
};

type RawPaymentMethodRow = {
  id: string;
  name: string;
  payment_type: string;
  is_default: boolean;
};

export async function fetchFoodExpenseTransactions(
  supabase: SupabaseServerClient,
  userId: string,
  startDate: string,
  endDate: string,
): Promise<
  | { ok: true; rows: FoodTransactionDbRow[] }
  | { ok: false; code?: string }
> {
  const rows: FoodTransactionDbRow[] = [];
  let from = 0;

  while (true) {
    const to = from + PAGE_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id, amount, transaction_type, category_id, spending_type, payment_method_id, merchant_name, description, transaction_date, transaction_time, notes, created_at",
      )
      .eq("user_id", userId)
      .eq("transaction_type", "expense")
      .gte("transaction_date", startDate)
      .lte("transaction_date", endDate)
      .order("transaction_date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (error) {
      return { ok: false, code: error.code };
    }

    const batch = (data ?? []) as FoodTransactionDbRow[];
    rows.push(...batch);

    if (batch.length < PAGE_BATCH_SIZE) {
      return { ok: true, rows };
    }

    from += PAGE_BATCH_SIZE;
  }
}

export async function fetchUserFoodDetails(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<
  | { ok: true; rows: FoodDetailsDbRow[] }
  | { ok: false; code?: string }
> {
  const rows: FoodDetailsDbRow[] = [];
  let from = 0;

  while (true) {
    const to = from + PAGE_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from("food_details")
      .select(
        "id, transaction_id, transaction_type, food_category, meal_type, food_item, restaurant_name, food_type, quantity, notes",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (error) {
      return { ok: false, code: error.code };
    }

    const batch = (data ?? []) as FoodDetailsDbRow[];
    rows.push(...batch);

    if (batch.length < PAGE_BATCH_SIZE) {
      return { ok: true, rows };
    }

    from += PAGE_BATCH_SIZE;
  }
}

async function fetchEarliestFoodExpenseDate(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<
  | { ok: true; earliestDate: string | null }
  | { ok: false; code?: string }
> {
  const { data, error } = await supabase
    .from("transactions")
    .select("transaction_date")
    .eq("user_id", userId)
    .eq("transaction_type", "expense")
    .order("transaction_date", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { ok: false, code: error.code };
  }

  return {
    ok: true,
    earliestDate: (data as { transaction_date?: string } | null)?.transaction_date ?? null,
  };
}

function buildFoodBudgetOverview(
  budgetRows: readonly BudgetDbRow[],
  expenseRows: readonly FoodTransactionDbRow[],
  foodCategories: readonly FoodCategoryRecord[],
  foodCategoryIds: ReadonlySet<string>,
  today: string,
): FoodBudgetOverview {
  const foodOnlyBudgets = budgetRows.filter(
    (b) => b.category_id !== null && foodCategoryIds.has(b.category_id),
  );

  const categoryLookup: BudgetCategoryLookup = new Map(
    foodCategories.map((c) => [c.id, { name: c.name, icon: c.icon }]),
  );

  const budgetTransactions: ExpenseTransactionRow[] = expenseRows.map((t) => ({
    id: t.id,
    amount: t.amount,
    transaction_type: t.transaction_type,
    category_id: t.category_id,
    transaction_date: t.transaction_date,
  }));

  const items: BudgetItem[] = foodOnlyBudgets
    .filter(
      (b) =>
        isValidIsoDateString(b.start_date) &&
        isValidIsoDateString(b.end_date) &&
        b.end_date >= b.start_date,
    )
    .map((b) =>
      calculateBudgetItem(b, categoryLookup, budgetTransactions, today),
    );

  const activeBudgets = items
    .filter((b) => b.lifecycle === "active" || b.lifecycle === "upcoming")
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const historicalBudgets = items
    .filter((b) => b.lifecycle === "ended")
    .sort((a, b) => b.endDate.localeCompare(a.endDate));

  const foodCategoriesForBudget: BudgetCategoryOption[] = foodCategories.map(
    (c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
    }),
  );

  return {
    activeBudgets,
    historicalBudgets,
    foodCategoriesForBudget,
  };
}

function resolveDefaultAndGroceryCategories(
  foodCategories: readonly FoodCategoryRecord[],
): { defaultCategoryId: string; groceriesCategoryId: string | null } {
  const groceries =
    foodCategories.find((c) => c.name.trim().toLowerCase() === "groceries")?.id ??
    null;
  const food =
    foodCategories.find((c) => c.name.trim().toLowerCase() === "food")?.id ??
    foodCategories.find(
      (c) => c.name.trim().toLowerCase() === "food & dining",
    )?.id ??
    foodCategories[0]?.id ??
    "";

  return {
    defaultCategoryId: food,
    groceriesCategoryId: groceries,
  };
}

/**
 * Loads all Food & Dining metrics, charts, insights, budget progress, and
 * filtered/paginated history for the verified authenticated user.
 */
export async function getFoodPageData(
  userId: string,
  filters: FoodFilterState,
  timeZone?: string | null,
): Promise<DataResult<FoodPageData>> {
  const today = getTodayInTimeZone(timeZone);
  const displayTimeZone = timeZone?.trim() || DEFAULT_TIMEZONE;

  const synthetic = loadIsolatedFoodSyntheticFixture();
  if (synthetic) {
    const allCats = mapRawFoodCategories(synthetic.categories);
    const foodCategories = allCats.filter((c) => c.isFoodCategory);
    const foodCategoryIds = new Set(foodCategories.map((c) => c.id));
    const categoryMap = new Map(allCats.map((c) => [c.id, c]));
    const paymentMap = new Map(synthetic.paymentMethods.map((p) => [p.id, p]));
    const detailsByTxId = new Map(
      synthetic.foodDetails.map((d) => [d.transaction_id, d]),
    );

    const earliest = synthetic.transactions.reduce<string | null>(
      (min, t) => (!min || t.transaction_date < min ? t.transaction_date : min),
      null,
    );
    const resolvedRange = resolveFoodDateRange(
      filters.preset,
      today,
      filters.from,
      filters.to,
      earliest,
    );

    const allFoodItems = joinFoodExpenseItems(
      synthetic.transactions,
      detailsByTxId,
      categoryMap,
      foodCategoryIds,
      paymentMap,
    );

    const budgetOverview = buildFoodBudgetOverview(
      synthetic.budgets ?? [],
      synthetic.transactions,
      foodCategories,
      foodCategoryIds,
      today,
    );

    const { defaultCategoryId, groceriesCategoryId } =
      resolveDefaultAndGroceryCategories(foodCategories);

    return {
      ok: true,
      data: assembleFoodReport({
        today,
        timezone: displayTimeZone,
        filters,
        resolvedRange,
        allFoodItems,
        budgetOverview,
        foodCategories,
        paymentMethods: synthetic.paymentMethods,
        defaultCategoryId,
        groceriesCategoryId,
      }),
    };
  }

  try {
    const supabase = await createClient();

    const [categoriesRes, paymentMethodsRes, budgetsRes, foodDetailsRes, earliestRes] =
      await Promise.all([
        supabase
          .from("categories")
          .select("id, name, icon, color, is_food_category")
          .eq("user_id", userId)
          .eq("transaction_type", "expense")
          .order("name", { ascending: true }),
        supabase
          .from("payment_methods")
          .select("id, name, payment_type, is_default")
          .eq("user_id", userId)
          .order("name", { ascending: true }),
        supabase
          .from("budgets")
          .select("id, category_id, budget_amount, period, start_date, end_date, created_at")
          .eq("user_id", userId)
          .order("start_date", { ascending: false }),
        fetchUserFoodDetails(supabase, userId),
        filters.preset === "all_time"
          ? fetchEarliestFoodExpenseDate(supabase, userId)
          : Promise.resolve({ ok: true as const, earliestDate: null }),
      ]);

    if (
      categoriesRes.error ||
      paymentMethodsRes.error ||
      budgetsRes.error ||
      !foodDetailsRes.ok ||
      !earliestRes.ok
    ) {
      console.error("[food] reference load failed", {
        categoriesCode: categoriesRes.error?.code,
        paymentCode: paymentMethodsRes.error?.code,
        budgetsCode: budgetsRes.error?.code,
      });
      return { ok: false, error: FOOD_LOAD_ERROR };
    }

    const allCats = mapRawFoodCategories((categoriesRes.data ?? []) as RawCategoryRow[]);
    const foodCategories = allCats.filter((c) => c.isFoodCategory);
    const foodCategoryIds = new Set(foodCategories.map((c) => c.id));
    const categoryMap = new Map(allCats.map((c) => [c.id, c]));

    const paymentMethods: PaymentMethodOption[] = (
      (paymentMethodsRes.data ?? []) as RawPaymentMethodRow[]
    ).map((row) => ({
      id: row.id,
      name: row.name,
      paymentType: row.payment_type,
      isDefault: Boolean(row.is_default),
    }));
    const paymentMap = new Map(paymentMethods.map((p) => [p.id, p]));

    const resolvedRange = resolveFoodDateRange(
      filters.preset,
      today,
      filters.from,
      filters.to,
      earliestRes.earliestDate,
    );

    const weekStart = getWeekStart(today);
    const monthRange = getMonthRange(today);
    const prevMonthRange = getPreviousMonthRangeIso(today);
    const budgetRows = (budgetsRes.data ?? []) as BudgetDbRow[];

    let fetchStart = resolvedRange.startDate;
    for (const d of [
      weekStart,
      monthRange.startDate,
      prevMonthRange.startDate,
      ...budgetRows
        .filter((b) => b.category_id && foodCategoryIds.has(b.category_id))
        .map((b) => b.start_date),
    ]) {
      if (isValidIsoDateString(d) && d < fetchStart) {
        fetchStart = d;
      }
    }

    let fetchEnd = resolvedRange.endDate;
    for (const d of [
      today,
      monthRange.endDate,
      ...budgetRows
        .filter((b) => b.category_id && foodCategoryIds.has(b.category_id))
        .map((b) => b.end_date),
    ]) {
      if (isValidIsoDateString(d) && d > fetchEnd) {
        fetchEnd = d;
      }
    }

    const txRes = await fetchFoodExpenseTransactions(
      supabase,
      userId,
      fetchStart,
      fetchEnd,
    );

    if (!txRes.ok) {
      console.error("[food] transactions load failed", { code: txRes.code });
      return { ok: false, error: FOOD_LOAD_ERROR };
    }

    const detailsByTxId = new Map(
      foodDetailsRes.rows.map((d) => [d.transaction_id, d]),
    );

    const allFoodItems = joinFoodExpenseItems(
      txRes.rows,
      detailsByTxId,
      categoryMap,
      foodCategoryIds,
      paymentMap,
    );

    const budgetOverview = buildFoodBudgetOverview(
      budgetRows,
      txRes.rows,
      foodCategories,
      foodCategoryIds,
      today,
    );

    const { defaultCategoryId, groceriesCategoryId } =
      resolveDefaultAndGroceryCategories(foodCategories);

    return {
      ok: true,
      data: assembleFoodReport({
        today,
        timezone: displayTimeZone,
        filters,
        resolvedRange,
        allFoodItems,
        budgetOverview,
        foodCategories,
        paymentMethods,
        defaultCategoryId,
        groceriesCategoryId,
      }),
    };
  } catch {
    return { ok: false, error: FOOD_LOAD_ERROR };
  }
}
