import type {
  AnalyticsCategoryRow,
  AnalyticsPaymentMethodRow,
  AnalyticsTransactionRow,
} from "@/lib/analytics/types";

/**
 * Independent expected-results calculator using integer paise and plain
 * iterative loops. Intentionally shares zero helper functions with
 * `src/lib/analytics/` so production calculation defects cannot mask themselves.
 */
export type IndependentExpectedSummary = {
  totalIncomePaise: number;
  totalExpensePaise: number;
  netSavingsPaise: number;
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
  needPaise: number;
  wantPaise: number;
  unclassifiedPaise: number;
  needsToWantsRatio: number | null;
  byCategory: Map<
    string,
    { name: string; paise: number; count: number; pct: number }
  >;
  byPaymentMethod: Map<
    string,
    { name: string; paise: number; count: number; pct: number }
  >;
  byMonth: Map<
    string,
    {
      incomePaise: number;
      expensePaise: number;
      netSavingsPaise: number;
      incomeCount: number;
      expenseCount: number;
    }
  >;
  highestCategory: { name: string; paise: number } | null;
  lowestCategory: { name: string; paise: number } | null;
  largestExpense: { amountPaise: number; merchant: string; date: string } | null;
  bestSavingsMonth: { monthKey: string; netSavingsPaise: number } | null;
  lowestSavingsMonth: { monthKey: string; netSavingsPaise: number } | null;
};

function parseDecimalToPaise(value: string | number): number {
  const raw = typeof value === "number" ? value.toFixed(2) : String(value).trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) {
    return 0;
  }
  const whole = Number.parseInt(match[1], 10);
  const frac = Number.parseInt((match[2] ?? "").padEnd(2, "0"), 10);
  return whole * 100 + frac;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeIndependentExpected(
  transactions: readonly AnalyticsTransactionRow[],
  categories: readonly AnalyticsCategoryRow[],
  paymentMethods: readonly AnalyticsPaymentMethodRow[],
  startDate: string,
  endDate: string,
): IndependentExpectedSummary {
  const expenseCatName = new Map<string, string>();
  for (const cat of categories) {
    if (cat.transaction_type === "expense") {
      expenseCatName.set(cat.id, cat.name);
    }
  }

  const pmName = new Map<string, string>();
  for (const pm of paymentMethods) {
    pmName.set(pm.id, pm.name);
  }

  let totalIncomePaise = 0;
  let totalExpensePaise = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let needPaise = 0;
  let wantPaise = 0;
  let unclassifiedPaise = 0;
  let largestExpense: {
    amountPaise: number;
    merchant: string;
    date: string;
  } | null = null;

  const catTotals = new Map<string, { name: string; paise: number; count: number }>();
  const pmTotals = new Map<string, { name: string; paise: number; count: number }>();
  const byMonth = new Map<
    string,
    {
      incomePaise: number;
      expensePaise: number;
      netSavingsPaise: number;
      incomeCount: number;
      expenseCount: number;
    }
  >();

  for (const row of transactions) {
    if (row.transaction_date < startDate || row.transaction_date > endDate) {
      continue;
    }

    const paise = parseDecimalToPaise(row.amount);
    if (paise <= 0) {
      continue;
    }

    const monthKey = `${row.transaction_date.slice(0, 7)}-01`;
    const mEntry = byMonth.get(monthKey) ?? {
      incomePaise: 0,
      expensePaise: 0,
      netSavingsPaise: 0,
      incomeCount: 0,
      expenseCount: 0,
    };

    if (row.transaction_type === "income") {
      totalIncomePaise += paise;
      incomeCount += 1;
      mEntry.incomePaise += paise;
      mEntry.incomeCount += 1;
    } else if (row.transaction_type === "expense") {
      totalExpensePaise += paise;
      expenseCount += 1;
      mEntry.expensePaise += paise;
      mEntry.expenseCount += 1;

      if (row.spending_type === "need") {
        needPaise += paise;
      } else if (row.spending_type === "want") {
        wantPaise += paise;
      } else {
        unclassifiedPaise += paise;
      }

      const cKey =
        row.category_id && expenseCatName.has(row.category_id)
          ? row.category_id
          : "__uncategorized__";
      const cName =
        row.category_id && expenseCatName.has(row.category_id)
          ? (expenseCatName.get(row.category_id) as string)
          : "Uncategorized";
      const cAcc = catTotals.get(cKey) ?? { name: cName, paise: 0, count: 0 };
      cAcc.paise += paise;
      cAcc.count += 1;
      catTotals.set(cKey, cAcc);

      const pKey =
        row.payment_method_id && pmName.has(row.payment_method_id)
          ? row.payment_method_id
          : "__unspecified__";
      const pName =
        row.payment_method_id && pmName.has(row.payment_method_id)
          ? (pmName.get(row.payment_method_id) as string)
          : "Unspecified";
      const pAcc = pmTotals.get(pKey) ?? { name: pName, paise: 0, count: 0 };
      pAcc.paise += paise;
      pAcc.count += 1;
      pmTotals.set(pKey, pAcc);

      if (!largestExpense || paise > largestExpense.amountPaise) {
        largestExpense = {
          amountPaise: paise,
          merchant: row.merchant_name?.trim() || "Untitled expense",
          date: row.transaction_date,
        };
      }
    }

    mEntry.netSavingsPaise = mEntry.incomePaise - mEntry.expensePaise;
    byMonth.set(monthKey, mEntry);
  }

  const netSavingsPaise = totalIncomePaise - totalExpensePaise;
  const savingsRatePct =
    totalIncomePaise > 0
      ? round1((netSavingsPaise / totalIncomePaise) * 100)
      : null;

  const byCategory = new Map<
    string,
    { name: string; paise: number; count: number; pct: number }
  >();
  for (const [k, v] of catTotals.entries()) {
    byCategory.set(k, {
      ...v,
      pct: totalExpensePaise > 0 ? round1((v.paise / totalExpensePaise) * 100) : 0,
    });
  }

  const byPaymentMethod = new Map<
    string,
    { name: string; paise: number; count: number; pct: number }
  >();
  for (const [k, v] of pmTotals.entries()) {
    byPaymentMethod.set(k, {
      ...v,
      pct: totalExpensePaise > 0 ? round1((v.paise / totalExpensePaise) * 100) : 0,
    });
  }

  const sortedCats = [...byCategory.values()].sort(
    (a, b) => b.paise - a.paise || a.name.localeCompare(b.name),
  );
  const highestCategory = sortedCats[0]
    ? { name: sortedCats[0].name, paise: sortedCats[0].paise }
    : null;
  const lowestCategory =
    sortedCats.length >= 2
      ? {
          name: sortedCats[sortedCats.length - 1].name,
          paise: sortedCats[sortedCats.length - 1].paise,
        }
      : null;

  const activeMonths = [...byMonth.entries()].filter(
    ([, m]) => m.incomeCount > 0 || m.expenseCount > 0,
  );
  activeMonths.sort(
    ([ak, av], [bk, bv]) =>
      bv.netSavingsPaise - av.netSavingsPaise || bk.localeCompare(ak),
  );

  const bestSavingsMonth = activeMonths[0]
    ? { monthKey: activeMonths[0][0], netSavingsPaise: activeMonths[0][1].netSavingsPaise }
    : null;
  const lowestSavingsMonth =
    activeMonths.length >= 2
      ? {
          monthKey: activeMonths[activeMonths.length - 1][0],
          netSavingsPaise: activeMonths[activeMonths.length - 1][1].netSavingsPaise,
        }
      : null;

  return {
    totalIncomePaise,
    totalExpensePaise,
    netSavingsPaise,
    savingsRatePct,
    incomeCount,
    expenseCount,
    needPaise,
    wantPaise,
    unclassifiedPaise,
    needsToWantsRatio:
      wantPaise > 0 ? round2(needPaise / wantPaise) : null,
    byCategory,
    byPaymentMethod,
    byMonth,
    highestCategory,
    lowestCategory,
    largestExpense,
    bestSavingsMonth,
    lowestSavingsMonth,
  };
}
