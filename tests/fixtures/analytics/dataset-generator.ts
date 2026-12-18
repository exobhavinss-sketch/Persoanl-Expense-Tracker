import type { AnalyticsTransactionRow } from "@/lib/analytics/types";
import { EXPENSE_CATEGORY_IDS, INCOME_CATEGORY_IDS } from "./categories";
import { PAYMENT_METHOD_IDS } from "./payment-methods";

const FIXED_SEED = 20261218;

/** Deterministic 32-bit PRNG (Mulberry32). */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatPaiseDecimal(paise: number): string {
  const whole = Math.floor(paise / 100);
  const frac = paise % 100;
  return `${whole}.${String(frac).padStart(2, "0")}`;
}

function makeUuid(index: number): string {
  const hex = index.toString(16).padStart(12, "0");
  return `a0000000-0000-4000-8000-${hex}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

type ExpenseTemplate = Readonly<{
  categoryId: string;
  weight: number;
  minPaise: number;
  maxPaise: number;
  spendingType: "need" | "want" | null | "unclassified";
  merchants: readonly string[];
  paymentMethodIds: readonly string[];
}>;

const EXPENSE_TEMPLATES: readonly ExpenseTemplate[] = [
  {
    categoryId: EXPENSE_CATEGORY_IDS.food,
    weight: 28,
    minPaise: 4500,
    maxPaise: 145000,
    spendingType: "want",
    merchants: ["Neighborhood Cafe", "Bistro Express", "Street Tiffin", "Tea Stall"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.upi, PAYMENT_METHOD_IDS.googlePay, PAYMENT_METHOD_IDS.cash],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.groceries,
    weight: 22,
    minPaise: 12000,
    maxPaise: 320000,
    spendingType: "need",
    merchants: ["Fresh Market", "SuperMart", "Organic Basket", "Corner Dairy"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.upi, PAYMENT_METHOD_IDS.debitCard, PAYMENT_METHOD_IDS.cash],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.transportation,
    weight: 16,
    minPaise: 2500,
    maxPaise: 95000,
    spendingType: "need",
    merchants: ["Metro Transit", "City Cab", "Fuel Station", "Commuter Rail"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.upi, PAYMENT_METHOD_IDS.googlePay, PAYMENT_METHOD_IDS.samsungWallet],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.shopping,
    weight: 10,
    minPaise: 35000,
    maxPaise: 450000,
    spendingType: "want",
    merchants: ["Apparel Store", "Home Goods", "Bookshop", "Electronics Mart"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.creditCard, PAYMENT_METHOD_IDS.debitCard, PAYMENT_METHOD_IDS.googlePay],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.entertainment,
    weight: 8,
    minPaise: 15000,
    maxPaise: 180000,
    spendingType: "want",
    merchants: ["Cinema Hall", "Streaming Sub", "Concert Ticket", "Gaming Store"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.creditCard, PAYMENT_METHOD_IDS.upi],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.education,
    weight: 4,
    minPaise: 40000,
    maxPaise: 250000,
    spendingType: "need",
    merchants: ["Course Platform", "Technical Books", "Exam Fee"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.debitCard, PAYMENT_METHOD_IDS.bankTransfer],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.healthcare,
    weight: 4,
    minPaise: 20000,
    maxPaise: 280000,
    spendingType: "need",
    merchants: ["City Pharmacy", "Clinic Visit", "Diagnostics Lab"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.upi, PAYMENT_METHOD_IDS.cash, PAYMENT_METHOD_IDS.debitCard],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.utilities,
    weight: 4,
    minPaise: 45000,
    maxPaise: 220000,
    spendingType: "need",
    merchants: ["Power Utility", "Fiber Broadband", "Water Board", "Mobile Postpaid"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.googlePay, PAYMENT_METHOD_IDS.bankTransfer, PAYMENT_METHOD_IDS.upi],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.travel,
    weight: 2,
    minPaise: 120000,
    maxPaise: 650000,
    spendingType: "want",
    merchants: ["Railways Booking", "Regional Airlines", "Highway Toll"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.creditCard, PAYMENT_METHOD_IDS.bankTransfer],
  },
  {
    categoryId: EXPENSE_CATEGORY_IDS.other,
    weight: 2,
    minPaise: 5000,
    maxPaise: 120000,
    spendingType: null,
    merchants: ["Misc Hardware", "Postal Courier", "Laundry Service"],
    paymentMethodIds: [PAYMENT_METHOD_IDS.other, PAYMENT_METHOD_IDS.cash],
  },
];

const ACTIVE_MONTHS: ReadonlyArray<{ year: number; month: number; maxDay: number }> = [
  { year: 2025, month: 11, maxDay: 30 },
  { year: 2025, month: 12, maxDay: 31 },
  { year: 2026, month: 1, maxDay: 31 },
  { year: 2026, month: 2, maxDay: 28 },
  { year: 2026, month: 3, maxDay: 31 },
  { year: 2026, month: 4, maxDay: 30 },
  { year: 2026, month: 5, maxDay: 31 },
  { year: 2026, month: 6, maxDay: 30 },
  { year: 2026, month: 7, maxDay: 31 },
  { year: 2026, month: 8, maxDay: 31 },
  { year: 2026, month: 9, maxDay: 30 },
  { year: 2026, month: 10, maxDay: 31 },
  { year: 2026, month: 11, maxDay: 30 },
  { year: 2026, month: 12, maxDay: 18 },
];

export function generateSyntheticTransactions(
  targetCount: number = 1524,
): AnalyticsTransactionRow[] {
  const rng = createSeededRng(FIXED_SEED);
  const rows: AnalyticsTransactionRow[] = [];
  let seq = 1;

  const pushRow = (row: Omit<AnalyticsTransactionRow, "id">) => {
    rows.push({ id: makeUuid(seq), ...row });
    seq += 1;
  };

  // 1. Leap-year boundary transactions (2024-02-01 and 2024-02-29)
  pushRow({
    amount: "75000.00",
    transaction_type: "income",
    category_id: INCOME_CATEGORY_IDS.salary,
    spending_type: null,
    payment_method_id: PAYMENT_METHOD_IDS.bankTransfer,
    merchant_name: "Leap Year Salary",
    transaction_date: "2024-02-01",
  });
  pushRow({
    amount: "1450.50",
    transaction_type: "expense",
    category_id: EXPENSE_CATEGORY_IDS.food,
    spending_type: "want",
    payment_method_id: PAYMENT_METHOD_IDS.upi,
    merchant_name: "Leap Day Dinner",
    transaction_date: "2024-02-29",
  });

  // 2. CSV formula-injection & quote-escaping edge case inside Dec 2026
  pushRow({
    amount: "275.25",
    transaction_type: "expense",
    category_id: EXPENSE_CATEGORY_IDS.food,
    spending_type: "want",
    payment_method_id: PAYMENT_METHOD_IDS.googlePay,
    merchant_name: '=SUM(A1), "Special" Cafe',
    transaction_date: "2026-12-07", // Monday (last_week start)
  });

  // 3. Explicit boundary & scenario anchors across ACTIVE_MONTHS (Nov 2025 – Dec 2026)
  for (const { year, month, maxDay } of ACTIVE_MONTHS) {
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;

    // 2026-09 intentionally has ZERO income (tests zero-income month & negative savings)
    if (monthKey !== "2026-09") {
      // Primary monthly salary on the 1st of each month
      pushRow({
        amount: monthKey === "2026-08" ? "82000.00" : "95000.00",
        transaction_type: "income",
        category_id: INCOME_CATEGORY_IDS.salary,
        spending_type: null,
        payment_method_id: PAYMENT_METHOD_IDS.bankTransfer,
        merchant_name: "Monthly Payroll",
        transaction_date: toIso(year, month, 1),
      });

      // Freelancing / Business / Other Income entries
      if (month % 2 === 0) {
        pushRow({
          amount: "24500.00",
          transaction_type: "income",
          category_id: INCOME_CATEGORY_IDS.freelancing,
          spending_type: null,
          payment_method_id: PAYMENT_METHOD_IDS.bankTransfer,
          merchant_name: "Client Retainer",
          transaction_date: toIso(year, month, Math.min(15, maxDay)),
        });
      } else {
        pushRow({
          amount: "16250.75",
          transaction_type: "income",
          category_id: INCOME_CATEGORY_IDS.business,
          spending_type: null,
          payment_method_id: PAYMENT_METHOD_IDS.upi,
          merchant_name: "Consulting Payout",
          transaction_date: toIso(year, month, Math.min(18, maxDay)),
        });
      }

      if (month % 3 === 0) {
        pushRow({
          amount: "4200.00",
          transaction_type: "income",
          category_id: INCOME_CATEGORY_IDS.otherIncome,
          spending_type: null,
          payment_method_id: PAYMENT_METHOD_IDS.bankTransfer,
          merchant_name: "Cashback & Interest",
          transaction_date: toIso(year, month, Math.min(maxDay, daysInMonth(year, month))),
        });
      }
    }

    // Monthly Rent on the 2nd (Need)
    pushRow({
      amount: "22000.00",
      transaction_type: "expense",
      category_id: EXPENSE_CATEGORY_IDS.rent,
      spending_type: "need",
      payment_method_id: PAYMENT_METHOD_IDS.bankTransfer,
      merchant_name: "Apartment Rent",
      transaction_date: toIso(year, month, 2),
    });

    // High-expense spike in 2026-08 (guarantees negative savings despite income!)
    if (monthKey === "2026-08") {
      pushRow({
        amount: "118500.00",
        transaction_type: "expense",
        category_id: EXPENSE_CATEGORY_IDS.travel,
        spending_type: "want",
        payment_method_id: PAYMENT_METHOD_IDS.creditCard,
        merchant_name: "Annual Family Trip",
        transaction_date: "2026-08-14",
      });
      pushRow({
        amount: "24999.00",
        transaction_type: "expense",
        category_id: EXPENSE_CATEGORY_IDS.shopping,
        spending_type: "want",
        payment_method_id: PAYMENT_METHOD_IDS.creditCard,
        merchant_name: "Laptop Upgrade",
        transaction_date: "2026-08-22",
      });
    }
  }

  // 4. Deterministic boundary coverage around anchorToday = 2026-12-18 (Friday)
  // Today (2026-12-18) multiple transactions on same day + small/large values
  pushRow({
    amount: "15.00",
    transaction_type: "expense",
    category_id: EXPENSE_CATEGORY_IDS.food,
    spending_type: "want",
    payment_method_id: PAYMENT_METHOD_IDS.cash,
    merchant_name: "Morning Chai",
    transaction_date: "2026-12-18",
  });
  pushRow({
    amount: "1250.00",
    transaction_type: "expense",
    category_id: EXPENSE_CATEGORY_IDS.groceries,
    spending_type: "need",
    payment_method_id: PAYMENT_METHOD_IDS.upi,
    merchant_name: "Fresh Market",
    transaction_date: "2026-12-18",
  });
  // Yesterday (2026-12-17)
  pushRow({
    amount: "640.00",
    transaction_type: "expense",
    category_id: EXPENSE_CATEGORY_IDS.transportation,
    spending_type: "need",
    payment_method_id: PAYMENT_METHOD_IDS.samsungWallet,
    merchant_name: "Metro Pass",
    transaction_date: "2026-12-17",
  });
  // Sunday of last_week (2026-12-13) & Monday of this_week (2026-12-14)
  pushRow({
    amount: "3200.00",
    transaction_type: "expense",
    category_id: EXPENSE_CATEGORY_IDS.entertainment,
    spending_type: "want",
    payment_method_id: PAYMENT_METHOD_IDS.creditCard,
    merchant_name: "Sunday Outing",
    transaction_date: "2026-12-13",
  });
  pushRow({
    amount: "890.00",
    transaction_type: "expense",
    category_id: EXPENSE_CATEGORY_IDS.utilities,
    spending_type: null, // Unclassified
    payment_method_id: null, // Unspecified payment method
    merchant_name: "Utility Top-up",
    transaction_date: "2026-12-14",
  });

  // 5. Weighted deterministic pool to reach targetCount (~1,524 rows)
  // Leaves 2026-04-20..2026-04-26 (full ISO week) completely empty
  // and keeps 2026-02 low-expense (fewer transactions & smaller amounts).
  const totalWeight = EXPENSE_TEMPLATES.reduce((sum, item) => sum + item.weight, 0);

  while (rows.length < targetCount) {
    const monthSlot = ACTIVE_MONTHS[Math.floor(rng() * ACTIVE_MONTHS.length)];
    // Make 2026-02 sparse (low-expense month) by skipping 75% of picks there
    if (monthSlot.year === 2026 && monthSlot.month === 2 && rng() < 0.75) {
      continue;
    }

    const day = 1 + Math.floor(rng() * monthSlot.maxDay);
    const dateIso = toIso(monthSlot.year, monthSlot.month, day);

    // Keep 2026-04-20..2026-04-26 empty (zero-transaction ISO week gap)
    if (dateIso >= "2026-04-20" && dateIso <= "2026-04-26") {
      continue;
    }

    // Pick weighted template
    let roll = rng() * totalWeight;
    let template = EXPENSE_TEMPLATES[0];
    for (const candidate of EXPENSE_TEMPLATES) {
      roll -= candidate.weight;
      if (roll <= 0) {
        template = candidate;
        break;
      }
    }

    const paiseSpan = template.maxPaise - template.minPaise;
    const rawPaise = template.minPaise + Math.floor(rng() * (paiseSpan + 1));
    // Lower amounts in Feb 2026 to reinforce low-expense month
    const paise =
      monthSlot.year === 2026 && monthSlot.month === 2
        ? Math.max(2500, Math.floor(rawPaise * 0.35))
        : rawPaise;

    const merchant =
      template.merchants[Math.floor(rng() * template.merchants.length)];
    const paymentMethodId =
      rng() < 0.02
        ? null
        : template.paymentMethodIds[
            Math.floor(rng() * template.paymentMethodIds.length)
          ];

    // ~12% unclassified expenses regardless of template
    const spendingType =
      rng() < 0.12
        ? rng() < 0.5
          ? null
          : "unclassified"
        : template.spendingType;

    pushRow({
      amount: formatPaiseDecimal(paise),
      transaction_type: "expense",
      category_id: template.categoryId,
      spending_type: spendingType,
      payment_method_id: paymentMethodId,
      merchant_name: merchant,
      transaction_date: dateIso,
    });
  }

  return rows;
}
