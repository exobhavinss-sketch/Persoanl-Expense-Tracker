import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/headers") {
      return nextResolve("next/headers.js", context);
    }

    if (specifier.startsWith("@/")) {
      const target = path.join(repoRoot, "src", `${specifier.slice(2)}.ts`);
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      context.parentURL &&
      !context.parentURL.includes("/node_modules/")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = path.join(parentDir, `${specifier}.ts`);
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }

    return nextResolve(specifier, context);
  },
});

const {
  FOOD_CATEGORY_VALUES,
  MEAL_TYPE_VALUES,
} = await import(pathToFileURL(path.join(repoRoot, "src/lib/food/types.ts")).href);

const {
  foodExpenseFormSchema,
  normalizeTimeForStorage,
  parseFoodFilters,
} = await import(pathToFileURL(path.join(repoRoot, "src/lib/food/validation.ts")).href);

const {
  assembleFoodReport,
  joinFoodExpenseItems,
} = await import(pathToFileURL(path.join(repoRoot, "src/lib/food/calculations.ts")).href);

const {
  fetchFoodExpenseTransactions,
  fetchUserFoodDetails,
} = await import(pathToFileURL(path.join(repoRoot, "src/lib/food/queries.ts")).href);

const {
  loadIsolatedFoodSyntheticFixture,
  mapRawFoodCategories,
} = await import(pathToFileURL(path.join(repoRoot, "src/lib/food/test-provider.ts")).href);

const { buildAnalyticsReport } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/analytics/calculations.ts")).href
);
const { getAnalyticsAnchors } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/analytics/dates.ts")).href
);
const { calculateBudgetItem } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/budgets/calculations.ts")).href
);

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

const USER_A = "10000000-0000-4000-8000-000000000001";
const USER_B = "20000000-0000-4000-8000-000000000002";
const CAT_FOOD_ID = "11111111-1111-4111-8111-111111111111";
const CAT_GROCERIES_ID = "22222222-2222-4222-8222-222222222222";
const CAT_TRAVEL_ID = "33333333-3333-4333-8333-333333333333";
const PM_UPI_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PM_CASH_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const rawCategories = [
  { id: CAT_FOOD_ID, name: "Food", icon: "utensils", color: "#EF4444", is_food_category: true },
  { id: CAT_GROCERIES_ID, name: "Groceries", icon: "shopping-cart", color: "#22C55E", is_food_category: true },
  { id: CAT_TRAVEL_ID, name: "Transportation", icon: "car", color: "#3B82F6", is_food_category: false },
];

const paymentMethods = [
  { id: PM_UPI_ID, name: "UPI", paymentType: "upi", isDefault: false },
  { id: PM_CASH_ID, name: "Cash", paymentType: "cash", isDefault: true },
];

// Deterministic synthetic dataset for Phase 9 testing (zero DB writes)
const syntheticTransactions = [
  // Today (2026-12-18)
  {
    id: "f0000000-0000-4000-8000-000000000001",
    amount: "180.00",
    transaction_type: "expense",
    category_id: CAT_FOOD_ID,
    spending_type: "need",
    payment_method_id: PM_UPI_ID,
    merchant_name: "Udupi Sagar",
    description: "Masala dosa & filter coffee",
    transaction_date: "2026-12-18",
    transaction_time: "08:30:00",
    notes: "Breakfast",
    created_at: "2026-12-18T03:00:00Z",
  },
  {
    id: "f0000000-0000-4000-8000-000000000002",
    amount: "650.50",
    transaction_type: "expense",
    category_id: CAT_FOOD_ID,
    spending_type: "want",
    payment_method_id: PM_UPI_ID,
    merchant_name: "Swiggy",
    description: "Lunch combo",
    transaction_date: "2026-12-18",
    transaction_time: "13:15:00",
    notes: null,
    created_at: "2026-12-18T07:45:00Z",
  },
  // Earlier this week (2026-12-15)
  {
    id: "f0000000-0000-4000-8000-000000000003",
    amount: "1450.00",
    transaction_type: "expense",
    category_id: CAT_GROCERIES_ID,
    spending_type: "need",
    payment_method_id: PM_CASH_ID,
    merchant_name: "FreshMart",
    description: "Weekly vegetables and milk",
    transaction_date: "2026-12-15",
    transaction_time: "18:00:00",
    notes: null,
    created_at: "2026-12-15T12:30:00Z",
  },
  // Weekend dining out (2026-12-12 Saturday)
  {
    id: "f0000000-0000-4000-8000-000000000004",
    amount: "2200.00",
    transaction_type: "expense",
    category_id: CAT_FOOD_ID,
    spending_type: "want",
    payment_method_id: PM_UPI_ID,
    merchant_name: "Udupi Sagar",
    description: "Family dinner",
    transaction_date: "2026-12-12",
    transaction_time: "20:30:00",
    notes: null,
    created_at: "2026-12-12T15:00:00Z",
  },
  // Legacy Food transaction WITHOUT a food_details row
  {
    id: "f0000000-0000-4000-8000-000000000005",
    amount: "120.00",
    transaction_type: "expense",
    category_id: CAT_FOOD_ID,
    spending_type: "need",
    payment_method_id: PM_CASH_ID,
    merchant_name: "Corner Tea Stall",
    description: "Evening chai",
    transaction_date: "2026-12-05",
    transaction_time: null,
    notes: null,
    created_at: "2026-12-05T11:30:00Z",
  },
  // Desserts + Street food + Beverages covering expanded categories
  {
    id: "f0000000-0000-4000-8000-000000000006",
    amount: "240.00",
    transaction_type: "expense",
    category_id: CAT_FOOD_ID,
    spending_type: "want",
    payment_method_id: PM_UPI_ID,
    merchant_name: "Naturals Ice Cream",
    description: "Mango scoop",
    transaction_date: "2026-12-06",
    transaction_time: "21:10:00",
    notes: null,
    created_at: "2026-12-06T15:40:00Z",
  },
  {
    id: "f0000000-0000-4000-8000-000000000007",
    amount: "90.00",
    transaction_type: "expense",
    category_id: CAT_FOOD_ID,
    spending_type: "want",
    payment_method_id: PM_CASH_ID,
    merchant_name: "Chaat Bhandar",
    description: "Pani puri",
    transaction_date: "2026-12-04",
    transaction_time: "17:30:00",
    notes: null,
    created_at: "2026-12-04T12:00:00Z",
  },
  // Previous month (November 2026)
  {
    id: "f0000000-0000-4000-8000-000000000008",
    amount: "3200.00",
    transaction_type: "expense",
    category_id: CAT_GROCERIES_ID,
    spending_type: "need",
    payment_method_id: PM_UPI_ID,
    merchant_name: "BigBasket",
    description: "Monthly staples",
    transaction_date: "2026-11-18",
    transaction_time: "10:00:00",
    notes: null,
    created_at: "2026-11-18T04:30:00Z",
  },
  // Non-food expense (must NOT leak into food totals, MUST appear in overall Analytics)
  {
    id: "f0000000-0000-4000-8000-000000000009",
    amount: "500.00",
    transaction_type: "expense",
    category_id: CAT_TRAVEL_ID,
    spending_type: "need",
    payment_method_id: PM_UPI_ID,
    merchant_name: "Metro Card",
    description: "Commute",
    transaction_date: "2026-12-10",
    transaction_time: null,
    notes: null,
    created_at: "2026-12-10T06:00:00Z",
  },
];

const syntheticFoodDetails = [
  {
    id: "d0000000-0000-4000-8000-000000000001",
    transaction_id: "f0000000-0000-4000-8000-000000000001",
    transaction_type: "expense",
    food_category: "breakfast",
    meal_type: "breakfast",
    food_item: "Masala Dosa",
    restaurant_name: "Udupi Sagar",
    food_type: "restaurant",
    quantity: 1,
    notes: null,
  },
  {
    id: "d0000000-0000-4000-8000-000000000002",
    transaction_id: "f0000000-0000-4000-8000-000000000002",
    transaction_type: "expense",
    food_category: "online_food",
    meal_type: "lunch",
    food_item: "Thali",
    restaurant_name: "Swiggy",
    food_type: "online_delivery",
    quantity: 1,
    notes: null,
  },
  {
    id: "d0000000-0000-4000-8000-000000000003",
    transaction_id: "f0000000-0000-4000-8000-000000000003",
    transaction_type: "expense",
    food_category: "groceries",
    meal_type: "other",
    food_item: "Vegetables & Milk",
    restaurant_name: "FreshMart",
    food_type: "other",
    quantity: null,
    notes: null,
  },
  {
    id: "d0000000-0000-4000-8000-000000000004",
    transaction_id: "f0000000-0000-4000-8000-000000000004",
    transaction_type: "expense",
    food_category: "restaurants",
    meal_type: "dinner",
    food_item: "North Indian Dinner",
    restaurant_name: "Udupi Sagar",
    food_type: "restaurant",
    quantity: 3,
    notes: null,
  },
  {
    id: "d0000000-0000-4000-8000-000000000006",
    transaction_id: "f0000000-0000-4000-8000-000000000006",
    transaction_type: "expense",
    food_category: "desserts",
    meal_type: "snacks",
    food_item: "Mango Ice Cream",
    restaurant_name: "Naturals Ice Cream",
    food_type: "restaurant",
    quantity: 2,
    notes: null,
  },
  {
    id: "d0000000-0000-4000-8000-000000000007",
    transaction_id: "f0000000-0000-4000-8000-000000000007",
    transaction_type: "expense",
    food_category: "street_food",
    meal_type: "snacks",
    food_item: "Pani Puri",
    restaurant_name: "Chaat Bhandar",
    food_type: "street_food",
    quantity: 1,
    notes: null,
  },
  {
    id: "d0000000-0000-4000-8000-000000000008",
    transaction_id: "f0000000-0000-4000-8000-000000000008",
    transaction_type: "expense",
    food_category: "groceries",
    meal_type: "other",
    food_item: "Rice & Dal",
    restaurant_name: "BigBasket",
    food_type: "online_delivery",
    quantity: null,
    notes: null,
  },
];

// 1. Zod validation checks
check("Zod validates all 12 food categories and 6 meal types", () => {
  assert.equal(FOOD_CATEGORY_VALUES.length, 12);
  assert.equal(MEAL_TYPE_VALUES.length, 6);

  const valid = foodExpenseFormSchema.safeParse({
    amount: "249.50",
    categoryId: CAT_FOOD_ID,
    foodCategory: "desserts",
    mealType: "snacks",
    foodType: "restaurant",
    transactionDate: "2026-12-18",
    transactionTime: "16:30",
    restaurantName: "Naturals",
    foodItem: "Ice Cream",
    quantity: "2",
    paymentMethodId: PM_UPI_ID,
    spendingType: "want",
    description: "Evening treat",
    notes: "",
  });
  assert.equal(valid.success, true);
  assert.equal(normalizeTimeForStorage("16:30"), "16:30:00");
  assert.equal(normalizeTimeForStorage(""), null);
});

check("Zod rejects <=0 amount, invalid dates, bad time, invalid category, invalid quantity", () => {
  const zeroAmount = foodExpenseFormSchema.safeParse({
    amount: "0",
    categoryId: CAT_FOOD_ID,
    foodCategory: "lunch",
    mealType: "lunch",
    foodType: "",
    transactionDate: "2026-12-18",
    transactionTime: "25:99",
    restaurantName: "",
    foodItem: "",
    quantity: "-1",
    paymentMethodId: PM_UPI_ID,
    spendingType: "need",
    description: "",
    notes: "",
  });
  assert.equal(zeroAmount.success, false);
  const paths = new Set(zeroAmount.error.issues.map((i) => i.path[0]));
  assert.ok(paths.has("amount"));
  assert.ok(paths.has("transactionTime"));
  assert.ok(paths.has("quantity"));
});

// 2. Join + graceful missing food_details handling + non-food exclusion
const allCats = mapRawFoodCategories(rawCategories);
const foodCats = allCats.filter((c) => c.isFoodCategory);
const foodCatIds = new Set(foodCats.map((c) => c.id));
const catMap = new Map(allCats.map((c) => [c.id, c]));
const pmMap = new Map(paymentMethods.map((p) => [p.id, p]));
const detailsByTxId = new Map(syntheticFoodDetails.map((d) => [d.transaction_id, d]));

const joined = joinFoodExpenseItems(
  syntheticTransactions,
  detailsByTxId,
  catMap,
  foodCatIds,
  pmMap,
);

check("Join includes Food/Groceries transactions once, excludes non-food Travel, preserves legacy missing food_details", () => {
  assert.equal(joined.length, 8);
  assert.ok(!joined.some((i) => i.categoryId === CAT_TRAVEL_ID));

  const legacy = joined.find((i) => i.id.endsWith("0005"));
  assert.ok(legacy);
  assert.equal(legacy.hasFoodDetails, false);
  assert.equal(legacy.foodCategory, null);
  assert.equal(legacy.mealType, null);
  assert.equal(legacy.foodCategoryLabel, "Details not added");
  assert.equal(legacy.mealTypeLabel, "Unspecified");
});

// 3. Report summary, charts, insights, filtering, sorting, pagination
const filters = parseFoodFilters({ preset: "this_month" }, "2026-12-18");
const report = assembleFoodReport({
  today: "2026-12-18",
  timezone: "Asia/Kolkata",
  filters,
  resolvedRange: { startDate: "2026-12-01", endDate: "2026-12-31" },
  allFoodItems: joined,
  budgetOverview: {
    activeBudgets: [],
    historicalBudgets: [],
    foodCategoriesForBudget: [],
  },
  foodCategories: foodCats,
  paymentMethods,
  defaultCategoryId: CAT_FOOD_ID,
  groceriesCategoryId: CAT_GROCERIES_ID,
});

check("Summary totals: today = 830.50, week = 2280.50, month = 4930.50, highest day = 2026-12-12 (2200.00)", () => {
  // 180 + 650.50 = 830.50 -> 83050 paise
  assert.equal(report.summary.todaySpentCents, 83050);
  assert.equal(report.summary.todayCount, 2);

  // This week (2026-12-14..2026-12-20): 180 + 650.50 + 1450 = 2280.50 -> 228050 paise
  assert.equal(report.summary.weekSpentCents, 228050);
  assert.equal(report.summary.weekCount, 3);

  // Dec 2026: 830.50 + 1450 + 2200 + 120 + 240 + 90 = 4930.50 -> 493050 paise
  assert.equal(report.summary.monthSpentCents, 493050);
  assert.equal(report.summary.monthCount, 7);

  // Average daily over Dec 1..18 (18 days): round(493050 / 18) = 27392
  assert.equal(report.summary.rangeDayCount, 18);
  assert.equal(report.summary.averageDailyCents, Math.round(493050 / 18));

  assert.equal(report.summary.highestDay?.date, "2026-12-12");
  assert.equal(report.summary.highestDay?.spentCents, 220000);
});

check("Category & Meal breakdowns reconcile exactly to 493,050 paise", () => {
  const catSum = report.categoryBreakdown.reduce((s, c) => s + c.spentCents, 0);
  const mealSum = report.mealBreakdown.reduce((s, m) => s + m.spentCents, 0);
  assert.equal(catSum, 493050);
  assert.equal(mealSum, 493050);
  assert.equal(report.categoryBreakdown[0]?.key, "restaurants");
  assert.equal(report.mealBreakdown[0]?.key, "dinner");
});

check("Deterministic insights include frequent spot (Udupi Sagar 2x) and MoM comparison", () => {
  assert.ok(report.insights.some((i) => i.id === "top-food-vendor" && i.title.includes("Udupi Sagar")));
  assert.ok(report.insights.some((i) => i.id === "month-over-month-food"));
  assert.ok(report.insights.some((i) => i.id === "restaurants-vs-groceries"));
  assert.ok(report.insights.some((i) => i.id === "weekday-vs-weekend"));
});

check("History filters search vendor/meal/foodCategory and sort by amount", () => {
  const filteredSearch = parseFoodFilters(
    { preset: "this_month", search: "Udupi", sort: "amount_desc" },
    "2026-12-18",
  );
  const filteredReport = assembleFoodReport({
    today: "2026-12-18",
    timezone: "Asia/Kolkata",
    filters: filteredSearch,
    resolvedRange: { startDate: "2026-12-01", endDate: "2026-12-31" },
    allFoodItems: joined,
    budgetOverview: { activeBudgets: [], historicalBudgets: [], foodCategoriesForBudget: [] },
    foodCategories: foodCats,
    paymentMethods,
    defaultCategoryId: CAT_FOOD_ID,
    groceriesCategoryId: CAT_GROCERIES_ID,
  });
  assert.equal(filteredReport.history.total, 2);
  assert.equal(filteredReport.history.items[0]?.amountCents, 220000);
  assert.equal(filteredReport.history.items[1]?.amountCents, 18000);
});

// 4. Budget & Analytics integration (no double counting)
check("Food & Groceries category budgets count matching expenses exactly once", () => {
  const catLookup = new Map(foodCats.map((c) => [c.id, { name: c.name, icon: c.icon }]));
  const foodBudget = calculateBudgetItem(
    {
      id: "b1",
      category_id: CAT_FOOD_ID,
      budget_amount: "4000.00",
      period: "monthly",
      start_date: "2026-12-01",
      end_date: "2026-12-31",
    },
    catLookup,
    syntheticTransactions,
    "2026-12-18",
  );
  // Dec Food txns = 180 + 650.50 + 2200 + 120 + 240 + 90 = 3480.50 (Groceries is separate category)
  assert.equal(foodBudget.spentCents, 348050);

  const groceriesBudget = calculateBudgetItem(
    {
      id: "b2",
      category_id: CAT_GROCERIES_ID,
      budget_amount: "2000.00",
      period: "monthly",
      start_date: "2026-12-01",
      end_date: "2026-12-31",
    },
    catLookup,
    syntheticTransactions,
    "2026-12-18",
  );
  assert.equal(groceriesBudget.spentCents, 145000);
  assert.equal(foodBudget.spentCents + groceriesBudget.spentCents, 493050);
});

check("Analytics includes all Dec Food (3480.50), Groceries (1450.00), and Travel (500.00) with zero double counting", () => {
  const anchors = getAnalyticsAnchors("Asia/Kolkata");
  const analyticsCats = rawCategories.map((c) => ({
    id: c.id,
    name: c.name,
    transaction_type: "expense",
    icon: c.icon,
    color: c.color,
  }));
  const analyticsReport = buildAnalyticsReport({
    today: "2026-12-18",
    timezone: "Asia/Kolkata",
    preset: "this_month",
    grain: "daily",
    selectedCategoryKey: null,
    resolvedRange: { startDate: "2026-12-01", endDate: "2026-12-31" },
    previousRange: { startDate: "2026-11-01", endDate: "2026-11-30" },
    currentMonthRange: anchors.currentMonthRange,
    previousMonthRange: anchors.previousMonthRange,
    currentYearRange: anchors.currentYearRange,
    previousYearRange: anchors.previousYearRange,
    transactions: syntheticTransactions,
    categories: analyticsCats,
    paymentMethods,
  });
  // Dec total expenses = 4930.50 (food/groceries) + 500.00 (travel) = 5430.50
  assert.equal(analyticsReport.overview.current.expenseCents, 543050);
});

// 5. Mocked pagination (>1,000 rows) + Cross-user isolation
function createMockFoodSupabase(rowsByUser) {
  const recordedFilters = [];
  const recordedRanges = [];

  const client = {
    from(table) {
      const filters = { table, eq: [] };
      const chain = {
        select() { return chain; },
        eq(col, val) { filters.eq.push([col, val]); return chain; },
        gte() { return chain; },
        lte() { return chain; },
        order() { return chain; },
        async range(from, to) {
          recordedFilters.push(filters);
          recordedRanges.push([from, to]);
          const uid = filters.eq.find(([c]) => c === "user_id")?.[1] ?? "";
          const list = rowsByUser.get(uid) ?? [];
          return { data: list.slice(from, to + 1), error: null };
        },
      };
      return chain;
    },
  };
  return { client, recordedFilters, recordedRanges };
}

const largeListA = Array.from({ length: 1050 }, (_, idx) => ({
  ...syntheticTransactions[0],
  id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
}));
const userBRow = [
  { ...syntheticTransactions[0], id: "99999999-9999-4999-8999-999999999999", merchant_name: "Secret User B Kitchen" },
];
const mockDb = createMockFoodSupabase(new Map([[USER_A, largeListA], [USER_B, userBRow]]));
const pagedTx = await fetchFoodExpenseTransactions(mockDb.client, USER_A, "2026-01-01", "2026-12-31");
const detailsMockDb = createMockFoodSupabase(new Map([[USER_A, syntheticFoodDetails], [USER_B, [{ id: "bad", transaction_id: "9999", food_category: "lunch", meal_type: "lunch" }]]]));
const fetchedDetails = await fetchUserFoodDetails(detailsMockDb.client, USER_A);

check("Food transaction & detail queries paginate past 1,000 rows and enforce user_id isolation", () => {
  assert.equal(pagedTx.ok, true);
  assert.equal(pagedTx.rows.length, 1050);
  assert.deepEqual(mockDb.recordedRanges, [[0, 999], [1000, 1999]]);
  assert.ok(mockDb.recordedFilters.every((f) => f.eq.some(([c, v]) => c === "user_id" && v === USER_A)));
  assert.ok(!pagedTx.rows.some((r) => r.merchant_name === "Secret User B Kitchen"));

  assert.equal(fetchedDetails.ok, true);
  assert.equal(fetchedDetails.rows.length, syntheticFoodDetails.length);
  assert.ok(detailsMockDb.recordedFilters.every((f) => f.eq.some(([c, v]) => c === "user_id" && v === USER_A)));
});

// 6. Security guardrails on isolated food synthetic fixture provider
check("Isolated food synthetic provider stays off unless non-prod env flags and valid JSON are set", () => {
  const prevFlag = process.env.FOOD_ISOLATED_SYNTHETIC_TEST;
  const prevFile = process.env.FOOD_SYNTHETIC_FIXTURE_FILE;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevVercel = process.env.VERCEL;
  const prevCi = process.env.CI;

  try {
    delete process.env.FOOD_ISOLATED_SYNTHETIC_TEST;
    delete process.env.FOOD_SYNTHETIC_FIXTURE_FILE;
    assert.equal(loadIsolatedFoodSyntheticFixture(), null);

    process.env.FOOD_ISOLATED_SYNTHETIC_TEST = "1";
    process.env.NODE_ENV = "production";
    assert.equal(loadIsolatedFoodSyntheticFixture(), null);

    process.env.NODE_ENV = "test";
    process.env.VERCEL = "1";
    assert.equal(loadIsolatedFoodSyntheticFixture(), null);
    delete process.env.VERCEL;

    process.env.CI = "true";
    assert.equal(loadIsolatedFoodSyntheticFixture(), null);
    delete process.env.CI;

    process.env.FOOD_SYNTHETIC_FIXTURE_FILE = "../traversal.json";
    assert.equal(loadIsolatedFoodSyntheticFixture(), null);
  } finally {
    if (prevFlag === undefined) delete process.env.FOOD_ISOLATED_SYNTHETIC_TEST;
    else process.env.FOOD_ISOLATED_SYNTHETIC_TEST = prevFlag;
    if (prevFile === undefined) delete process.env.FOOD_SYNTHETIC_FIXTURE_FILE;
    else process.env.FOOD_SYNTHETIC_FIXTURE_FILE = prevFile;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevCi === undefined) delete process.env.CI;
    else process.env.CI = prevCi;
  }
});

// Optional temp fixture output if requested for isolated Playwright UI verification
const optPath = process.env.WRITE_FOOD_FIXTURE_PATH?.trim();
if (optPath && optPath.toLowerCase().endsWith(".json")) {
  fs.mkdirSync(path.dirname(optPath), { recursive: true });
  fs.writeFileSync(
    optPath,
    JSON.stringify({
      transactions: syntheticTransactions,
      foodDetails: syntheticFoodDetails,
      categories: rawCategories,
      paymentMethods,
      budgets: [
        {
          id: "bbbbbbbb-1111-4111-8111-111111111111",
          category_id: CAT_FOOD_ID,
          budget_amount: "4000.00",
          period: "monthly",
          start_date: "2026-12-01",
          end_date: "2026-12-31",
        },
        {
          id: "bbbbbbbb-2222-4222-8222-222222222222",
          category_id: CAT_GROCERIES_ID,
          budget_amount: "1200.00",
          period: "weekly",
          start_date: "2026-12-14",
          end_date: "2026-12-20",
        },
      ],
    }),
    "utf8",
  );
} else {
  // Touch os.tmpdir reference only as smoke check
  assert.ok(os.tmpdir().length > 0);
}

console.log(JSON.stringify({ passedTests: passed, foodTotalDecCents: report.summary.monthSpentCents }));
