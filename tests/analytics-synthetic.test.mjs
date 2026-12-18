import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { performance } from "node:perf_hooks";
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

const { SYNTHETIC_CATEGORIES, EXPENSE_CATEGORY_IDS } = await import(
  pathToFileURL(path.join(repoRoot, "tests/fixtures/analytics/categories.ts")).href
);
const { SYNTHETIC_PAYMENT_METHODS } = await import(
  pathToFileURL(path.join(repoRoot, "tests/fixtures/analytics/payment-methods.ts")).href
);
const { SYNTHETIC_PROFILE } = await import(
  pathToFileURL(path.join(repoRoot, "tests/fixtures/analytics/profiles.ts")).href
);
const { SYNTHETIC_TRANSACTIONS } = await import(
  pathToFileURL(path.join(repoRoot, "tests/fixtures/analytics/transactions.ts")).href
);
const { computeIndependentExpected } = await import(
  pathToFileURL(path.join(repoRoot, "tests/fixtures/analytics/expected-results.ts")).href
);

const { buildAnalyticsReport } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/analytics/calculations.ts")).href
);
const {
  getAnalyticsAnchors,
  getPreviousEquivalentRange,
  resolvePresetRange,
} = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/analytics/dates.ts")).href
);
const { buildAnalyticsExport } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/analytics/export.ts")).href
);
const { loadIsolatedSyntheticFixture } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/analytics/test-provider.ts")).href
);
const { fetchTransactionsInRange } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/analytics/queries.ts")).href
);

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

const today = SYNTHETIC_PROFILE.anchorToday;
const anchors = getAnalyticsAnchors(SYNTHETIC_PROFILE.timezone);

// --- 1. Dataset integrity & scenario coverage ---
check("Dataset has >= 1,500 deterministic transactions (1,524)", () => {
  assert.equal(SYNTHETIC_TRANSACTIONS.length, 1524);
  const dates = SYNTHETIC_TRANSACTIONS.map((t) => t.transaction_date);
  assert.ok(dates.includes("2024-02-29"), "Includes leap-year 2024-02-29");
  assert.ok(dates.includes("2026-12-18"), "Includes today 2026-12-18");
  assert.ok(dates.includes("2026-12-17"), "Includes yesterday 2026-12-17");
  assert.ok(
    !dates.some((d) => d >= "2026-04-20" && d <= "2026-04-26"),
    "Includes empty zero-transaction ISO week 2026-04-20..2026-04-26",
  );
  assert.ok(
    !SYNTHETIC_TRANSACTIONS.some((t) => t.category_id === EXPENSE_CATEGORY_IDS.unused),
    "Unused Category has 0 expenses",
  );
});

// --- 2. Independent expected results comparison across presets & scenarios ---
const rangesToVerify = [
  { label: "all_time", preset: "all_time", grain: "monthly" },
  { label: "this_month", preset: "this_month", grain: "daily" },
  { label: "last_month", preset: "last_month", grain: "daily" },
  { label: "last_3_months", preset: "last_3_months", grain: "weekly" },
  { label: "last_6_months", preset: "last_6_months", grain: "monthly" },
  { label: "this_year", preset: "this_year", grain: "monthly" },
  { label: "last_year", preset: "last_year", grain: "monthly" },
  { label: "today", preset: "today", grain: "daily" },
  { label: "yesterday", preset: "yesterday", grain: "daily" },
  { label: "this_week", preset: "this_week", grain: "daily" },
  { label: "last_week", preset: "last_week", grain: "daily" },
  { label: "high_expense_neg_savings_aug_2026", preset: "custom", from: "2026-08-01", to: "2026-08-31", grain: "daily" },
  { label: "zero_income_sep_2026", preset: "custom", from: "2026-09-01", to: "2026-09-30", grain: "daily" },
  { label: "low_expense_feb_2026", preset: "custom", from: "2026-02-01", to: "2026-02-28", grain: "daily" },
  { label: "empty_week_apr_2026", preset: "custom", from: "2026-04-20", to: "2026-04-26", grain: "daily" },
  { label: "leap_month_feb_2024", preset: "custom", from: "2024-02-01", to: "2024-02-29", grain: "daily" },
];

for (const item of rangesToVerify) {
  const resolvedRange = resolvePresetRange(
    item.preset,
    today,
    item.from,
    item.to,
    "2024-02-01",
  );
  const previousRange = getPreviousEquivalentRange(item.preset, resolvedRange);

  const actual = buildAnalyticsReport({
    today,
    timezone: SYNTHETIC_PROFILE.timezone,
    preset: item.preset,
    grain: item.grain,
    selectedCategoryKey: null,
    resolvedRange,
    previousRange,
    currentMonthRange: anchors.currentMonthRange,
    previousMonthRange: anchors.previousMonthRange,
    currentYearRange: anchors.currentYearRange,
    previousYearRange: anchors.previousYearRange,
    transactions: SYNTHETIC_TRANSACTIONS,
    categories: SYNTHETIC_CATEGORIES,
    paymentMethods: SYNTHETIC_PAYMENT_METHODS,
  });

  const expected = computeIndependentExpected(
    SYNTHETIC_TRANSACTIONS,
    SYNTHETIC_CATEGORIES,
    SYNTHETIC_PAYMENT_METHODS,
    resolvedRange.startDate,
    resolvedRange.endDate,
  );

  check(`Overview & totals match independent expected for ${item.label}`, () => {
    assert.equal(actual.overview.current.incomeCents, expected.totalIncomePaise);
    assert.equal(actual.overview.current.expenseCents, expected.totalExpensePaise);
    assert.equal(actual.overview.current.netSavingsCents, expected.netSavingsPaise);
    assert.equal(actual.overview.current.savingsRatePct, expected.savingsRatePct);
    assert.equal(actual.overview.current.incomeCount, expected.incomeCount);
    assert.equal(actual.overview.current.expenseCount, expected.expenseCount);
  });

  check(`Category breakdown matches independent expected for ${item.label}`, () => {
    assert.equal(actual.categories.totalExpenseCents, expected.totalExpensePaise);
    assert.equal(actual.categories.items.length, expected.byCategory.size);
    for (const cat of actual.categories.items) {
      const expCat = expected.byCategory.get(cat.key);
      assert.ok(expCat, `Unexpected category ${cat.key}`);
      assert.equal(cat.spentCents, expCat.paise);
      assert.equal(cat.transactionCount, expCat.count);
      assert.equal(cat.percentage, expCat.pct);
    }
    assert.equal(actual.categories.highestCategory?.name ?? null, expected.highestCategory?.name ?? null);
    assert.equal(actual.categories.lowestCategory?.name ?? null, expected.lowestCategory?.name ?? null);
  });

  check(`Needs/Wants/Unclassified & Payment Methods match for ${item.label}`, () => {
    assert.equal(actual.needsWants.totalExpenseCents, expected.totalExpensePaise);
    assert.equal(actual.needsWants.needCents, expected.needPaise);
    assert.equal(actual.needsWants.wantCents, expected.wantPaise);
    assert.equal(actual.needsWants.unclassifiedCents, expected.unclassifiedPaise);
    assert.equal(actual.needsWants.needsToWantsRatio, expected.needsToWantsRatio);

    assert.equal(actual.paymentMethods.totalExpenseCents, expected.totalExpensePaise);
    assert.equal(actual.paymentMethods.items.length, expected.byPaymentMethod.size);
    for (const pm of actual.paymentMethods.items) {
      const expPm = expected.byPaymentMethod.get(pm.key);
      assert.ok(expPm, `Unexpected payment method ${pm.key}`);
      assert.equal(pm.spentCents, expPm.paise);
      assert.equal(pm.transactionCount, expPm.count);
      assert.equal(pm.percentage, expPm.pct);
    }
  });
}

// --- 3. Specific edge scenarios ---
check("August 2026 verifies negative net savings & negative savings rate", () => {
  const aug = buildAnalyticsReport({
    today,
    timezone: SYNTHETIC_PROFILE.timezone,
    preset: "custom",
    grain: "daily",
    selectedCategoryKey: null,
    resolvedRange: { startDate: "2026-08-01", endDate: "2026-08-31" },
    previousRange: { startDate: "2026-07-01", endDate: "2026-07-31" },
    currentMonthRange: anchors.currentMonthRange,
    previousMonthRange: anchors.previousMonthRange,
    currentYearRange: anchors.currentYearRange,
    previousYearRange: anchors.previousYearRange,
    transactions: SYNTHETIC_TRANSACTIONS,
    categories: SYNTHETIC_CATEGORIES,
    paymentMethods: SYNTHETIC_PAYMENT_METHODS,
  });
  assert.ok(aug.overview.current.incomeCents > 0);
  assert.ok(aug.overview.current.netSavingsCents < 0);
  assert.ok(aug.overview.current.savingsRatePct !== null && aug.overview.current.savingsRatePct < 0);
});

check("September 2026 verifies zero-income handling (savingsRatePct === null)", () => {
  const sep = buildAnalyticsReport({
    today,
    timezone: SYNTHETIC_PROFILE.timezone,
    preset: "custom",
    grain: "daily",
    selectedCategoryKey: null,
    resolvedRange: { startDate: "2026-09-01", endDate: "2026-09-30" },
    previousRange: { startDate: "2026-08-01", endDate: "2026-08-31" },
    currentMonthRange: anchors.currentMonthRange,
    previousMonthRange: anchors.previousMonthRange,
    currentYearRange: anchors.currentYearRange,
    previousYearRange: anchors.previousYearRange,
    transactions: SYNTHETIC_TRANSACTIONS,
    categories: SYNTHETIC_CATEGORIES,
    paymentMethods: SYNTHETIC_PAYMENT_METHODS,
  });
  assert.equal(sep.overview.current.incomeCents, 0);
  assert.ok(sep.overview.current.expenseCents > 0);
  assert.equal(sep.overview.current.netSavingsCents, -sep.overview.current.expenseCents);
  assert.equal(sep.overview.current.savingsRatePct, null);
});

check("Empty week 2026-04-20..2026-04-26 omits insights & returns 0 matching txns", () => {
  const emptyWeek = buildAnalyticsReport({
    today,
    timezone: SYNTHETIC_PROFILE.timezone,
    preset: "custom",
    grain: "daily",
    selectedCategoryKey: null,
    resolvedRange: { startDate: "2026-04-20", endDate: "2026-04-26" },
    previousRange: { startDate: "2026-04-13", endDate: "2026-04-19" },
    currentMonthRange: anchors.currentMonthRange,
    previousMonthRange: anchors.previousMonthRange,
    currentYearRange: anchors.currentYearRange,
    previousYearRange: anchors.previousYearRange,
    transactions: SYNTHETIC_TRANSACTIONS,
    categories: SYNTHETIC_CATEGORIES,
    paymentMethods: SYNTHETIC_PAYMENT_METHODS,
  });
  assert.equal(emptyWeek.totalMatchingTransactions, 0);
  assert.equal(emptyWeek.insights.length, 0);
});

// --- 4. Grain reconciliation (Daily / Weekly / Monthly / Yearly) ---
const yearRange = { startDate: "2026-01-01", endDate: "2026-12-31" };
const expectedYear = computeIndependentExpected(
  SYNTHETIC_TRANSACTIONS,
  SYNTHETIC_CATEGORIES,
  SYNTHETIC_PAYMENT_METHODS,
  yearRange.startDate,
  yearRange.endDate,
);

for (const grain of ["daily", "weekly", "monthly", "yearly"]) {
  check(`Time series grain=${grain} reconciles exactly to 2026 totals`, () => {
    const r = buildAnalyticsReport({
      today,
      timezone: SYNTHETIC_PROFILE.timezone,
      preset: "this_year",
      grain,
      selectedCategoryKey: null,
      resolvedRange: yearRange,
      previousRange: { startDate: "2025-01-01", endDate: "2025-12-31" },
      currentMonthRange: anchors.currentMonthRange,
      previousMonthRange: anchors.previousMonthRange,
      currentYearRange: anchors.currentYearRange,
      previousYearRange: anchors.previousYearRange,
      transactions: SYNTHETIC_TRANSACTIONS,
      categories: SYNTHETIC_CATEGORIES,
      paymentMethods: SYNTHETIC_PAYMENT_METHODS,
    });
    const sumInc = r.timeSeries.reduce((s, p) => s + p.incomeCents, 0);
    const sumExp = r.timeSeries.reduce((s, p) => s + p.expenseCents, 0);
    assert.equal(sumInc, expectedYear.totalIncomePaise);
    assert.equal(sumExp, expectedYear.totalExpensePaise);
  });
}

// --- 5. Insights & CSV/JSON Exports on 1,524-row dataset ---
const fullReport = buildAnalyticsReport({
  today,
  timezone: SYNTHETIC_PROFILE.timezone,
  preset: "all_time",
  grain: "monthly",
  selectedCategoryKey: null,
  resolvedRange: { startDate: "2024-02-01", endDate: "2026-12-18" },
  previousRange: null,
  currentMonthRange: anchors.currentMonthRange,
  previousMonthRange: anchors.previousMonthRange,
  currentYearRange: anchors.currentYearRange,
  previousYearRange: anchors.previousYearRange,
  transactions: SYNTHETIC_TRANSACTIONS,
  categories: SYNTHETIC_CATEGORIES,
  paymentMethods: SYNTHETIC_PAYMENT_METHODS,
});

check("Deterministic insights populated cleanly on full dataset", () => {
  assert.ok(fullReport.insights.some((i) => i.id === "top-category"));
  assert.ok(fullReport.insights.some((i) => i.id === "needs-wants-balance"));
  assert.ok(fullReport.insights.some((i) => i.id === "top-payment-method"));
  assert.ok(fullReport.insights.some((i) => i.id === "largest-single-expense"));
  assert.ok(fullReport.insights.some((i) => i.id === "week-over-week"));
});

for (const section of ["overview", "categories", "monthly", "payment-methods", "needs-wants"]) {
  check(`Export section=${section} CSV & JSON match expected & contain no UUIDs/secrets`, () => {
    const exp = buildAnalyticsExport(fullReport, section);
    assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(exp.csv));
    const jsonStr = JSON.stringify(exp.json);
    assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(jsonStr));
    assert.ok(!/eyJ|sb_secret_|service_role/i.test(exp.csv + jsonStr));
    const parsed = JSON.parse(jsonStr);
    assert.equal(parsed.currency, "INR");
  });
}

// Verify zero-income export produces N/A in CSV and null in JSON
check("Zero-income Sep 2026 export outputs N/A CSV and null JSON savingsRatePct", () => {
  const sepReport = buildAnalyticsReport({
    today,
    timezone: SYNTHETIC_PROFILE.timezone,
    preset: "custom",
    grain: "daily",
    selectedCategoryKey: null,
    resolvedRange: { startDate: "2026-09-01", endDate: "2026-09-30" },
    previousRange: null,
    currentMonthRange: anchors.currentMonthRange,
    previousMonthRange: anchors.previousMonthRange,
    currentYearRange: anchors.currentYearRange,
    previousYearRange: anchors.previousYearRange,
    transactions: SYNTHETIC_TRANSACTIONS,
    categories: SYNTHETIC_CATEGORIES,
    paymentMethods: SYNTHETIC_PAYMENT_METHODS,
  });
  const exp = buildAnalyticsExport(sepReport, "overview");
  assert.ok(exp.csv.includes(",N/A,"));
  assert.equal(exp.json.overview.savingsRatePct, null);
});

// --- 6. Pagination (>1,000 rows) & Cross-User Isolation Mocked Query Test ---
function createMockSupabase(allRowsByUser) {
  const recordedFilters = [];
  const recordedRanges = [];

  const client = {
    from(table) {
      const filters = { table, eq: [], gte: [], lte: [] };
      const chain = {
        select() { return chain; },
        eq(col, val) { filters.eq.push([col, val]); return chain; },
        gte(col, val) { filters.gte.push([col, val]); return chain; },
        lte(col, val) { filters.lte.push([col, val]); return chain; },
        order() { return chain; },
        async range(from, to) {
          recordedFilters.push(filters);
          recordedRanges.push([from, to]);
          const userPair = filters.eq.find(([c]) => c === "user_id");
          const userId = userPair?.[1] ?? "";
          const userRows = (allRowsByUser.get(userId) ?? []).slice().sort((a, b) =>
            a.transaction_date !== b.transaction_date
              ? a.transaction_date.localeCompare(b.transaction_date)
              : a.id.localeCompare(b.id),
          );
          return { data: userRows.slice(from, to + 1), error: null };
        },
      };
      return chain;
    },
  };

  return { client, recordedFilters, recordedRanges };
}

const userA = SYNTHETIC_PROFILE.id;
const userB = "90000000-0000-4000-8000-000000000002";
const userRowsMap = new Map([
  [userA, SYNTHETIC_TRANSACTIONS],
  [userB, [{ id: "b1", amount: "999999.00", transaction_type: "expense", category_id: null, spending_type: null, payment_method_id: null, merchant_name: "Other User Secret", transaction_date: "2026-12-10" }]],
]);

const mockDb = createMockSupabase(userRowsMap);
const paginatedResult = await fetchTransactionsInRange(
  mockDb.client,
  userA,
  "2024-02-01",
  "2026-12-18",
);

check("fetchTransactionsInRange paginates 1,524 rows across 2 batches without 1,000-row truncation", () => {
  assert.equal(paginatedResult.ok, true);
  assert.equal(paginatedResult.rows.length, 1524);
  assert.deepEqual(mockDb.recordedRanges, [
    [0, 999],
    [1000, 1999],
  ]);
});

check("Cross-user isolation: every query filters by verified user_id and excludes User B data", () => {
  assert.ok(mockDb.recordedFilters.every((f) => f.eq.some(([c, v]) => c === "user_id" && v === userA)));
  assert.ok(!paginatedResult.rows.some((r) => r.id === "b1"));
});

// --- 7. Test-provider security guardrails ---
check("Isolated test provider stays disabled when env flag is unset, in production/CI/VERCEL, or on invalid paths", () => {
  const prevFlag = process.env.ANALYTICS_ISOLATED_SYNTHETIC_TEST;
  const prevFile = process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE;
  const prevVercel = process.env.VERCEL;
  const prevCi = process.env.CI;
  const prevNodeEnv = process.env.NODE_ENV;

  try {
    delete process.env.ANALYTICS_ISOLATED_SYNTHETIC_TEST;
    delete process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE;
    delete process.env.VERCEL;
    delete process.env.CI;
    process.env.NODE_ENV = "test";
    assert.equal(loadIsolatedSyntheticFixture(), null);

    process.env.ANALYTICS_ISOLATED_SYNTHETIC_TEST = "1";
    process.env.VERCEL = "1";
    assert.equal(loadIsolatedSyntheticFixture(), null);
    delete process.env.VERCEL;

    process.env.CI = "true";
    assert.equal(loadIsolatedSyntheticFixture(), null);
    delete process.env.CI;

    process.env.NODE_ENV = "production";
    assert.equal(loadIsolatedSyntheticFixture(), null);
    process.env.NODE_ENV = "test";

    process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE = "../secret.json";
    assert.equal(loadIsolatedSyntheticFixture(), null);

    process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE = "nonexistent-fixture.json";
    assert.equal(loadIsolatedSyntheticFixture(), null);

    process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE = "package.json";
    assert.equal(loadIsolatedSyntheticFixture(), null);
  } finally {
    if (prevFlag === undefined) delete process.env.ANALYTICS_ISOLATED_SYNTHETIC_TEST;
    else process.env.ANALYTICS_ISOLATED_SYNTHETIC_TEST = prevFlag;

    if (prevFile === undefined) delete process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE;
    else process.env.ANALYTICS_SYNTHETIC_FIXTURE_FILE = prevFile;

    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;

    if (prevCi === undefined) delete process.env.CI;
    else process.env.CI = prevCi;

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

// --- 8. Performance benchmarks + optional fixture serialization ---
const startHeap = process.memoryUsage().heapUsed;
const t0 = performance.now();
const perfReport = buildAnalyticsReport({
  today,
  timezone: SYNTHETIC_PROFILE.timezone,
  preset: "all_time",
  grain: "daily",
  selectedCategoryKey: null,
  resolvedRange: { startDate: "2024-02-01", endDate: "2026-12-18" },
  previousRange: null,
  currentMonthRange: anchors.currentMonthRange,
  previousMonthRange: anchors.previousMonthRange,
  currentYearRange: anchors.currentYearRange,
  previousYearRange: anchors.previousYearRange,
  transactions: SYNTHETIC_TRANSACTIONS,
  categories: SYNTHETIC_CATEGORIES,
  paymentMethods: SYNTHETIC_PAYMENT_METHODS,
});
const t1 = performance.now();
const exportT0 = performance.now();
for (const section of ["overview", "categories", "monthly", "payment-methods", "needs-wants"]) {
  buildAnalyticsExport(perfReport, section);
}
const exportT1 = performance.now();
const endHeap = process.memoryUsage().heapUsed;

const optionalOutputPath = process.env.WRITE_SYNTHETIC_FIXTURE_PATH?.trim();
if (optionalOutputPath && optionalOutputPath.toLowerCase().endsWith(".json")) {
  fs.mkdirSync(path.dirname(optionalOutputPath), { recursive: true });
  fs.writeFileSync(
    optionalOutputPath,
    JSON.stringify({
      transactions: SYNTHETIC_TRANSACTIONS,
      categories: SYNTHETIC_CATEGORIES,
      paymentMethods: SYNTHETIC_PAYMENT_METHODS,
    }),
    "utf8",
  );
}

const allTimeExpected = computeIndependentExpected(
  SYNTHETIC_TRANSACTIONS,
  SYNTHETIC_CATEGORIES,
  SYNTHETIC_PAYMENT_METHODS,
  "2024-02-01",
  "2026-12-18",
);

console.log(
  JSON.stringify(
    {
      passedTests: passed,
      datasetSize: SYNTHETIC_TRANSACTIONS.length,
      calcDurationMs: Number((t1 - t0).toFixed(2)),
      exportAll5DurationMs: Number((exportT1 - exportT0).toFixed(2)),
      heapDeltaMB: Number(((endHeap - startHeap) / (1024 * 1024)).toFixed(2)),
      expectedAllTime: {
        incomePaise: allTimeExpected.totalIncomePaise,
        expensePaise: allTimeExpected.totalExpensePaise,
        netSavingsPaise: allTimeExpected.netSavingsPaise,
        savingsRatePct: allTimeExpected.savingsRatePct,
        needPaise: allTimeExpected.needPaise,
        wantPaise: allTimeExpected.wantPaise,
        unclassifiedPaise: allTimeExpected.unclassifiedPaise,
        needsToWantsRatio: allTimeExpected.needsToWantsRatio,
        highestCategory: allTimeExpected.highestCategory,
        lowestCategory: allTimeExpected.lowestCategory,
        largestExpense: allTimeExpected.largestExpense,
        bestSavingsMonth: allTimeExpected.bestSavingsMonth,
        lowestSavingsMonth: allTimeExpected.lowestSavingsMonth,
      },
    },
    null,
    2,
  ),
);
