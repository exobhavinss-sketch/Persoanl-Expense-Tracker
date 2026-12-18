import { createClient } from "@/lib/supabase/server";
import {
  TRANSACTIONS_PAGE_SIZE,
  type TransactionFilters,
} from "@/lib/transactions/filters";
import {
  formatAmountForInput,
  toCents,
  toSpendingType,
} from "@/lib/transactions/format";
import type {
  CategoryOption,
  DashboardData,
  DataResult,
  PaymentMethodOption,
  TransactionItem,
  TransactionType,
} from "@/lib/transactions/types";

const LEDGER_COLUMNS =
  "id, amount, transaction_type, category_id, spending_type, payment_method_id, merchant_name, description, transaction_date, created_at";

export const LEDGER_LOAD_ERROR =
  "We couldn't load your transactions right now. Please try again.";
export const DASHBOARD_LOAD_ERROR =
  "We couldn't load your transaction summary right now. Please try again.";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type CategoryRow = {
  id: string;
  name: string;
  transaction_type: string;
  icon: string | null;
  color: string | null;
  is_default: boolean;
};

type PaymentMethodRow = {
  id: string;
  name: string;
  payment_type: string;
  is_default: boolean;
};

export type TransactionDbRow = {
  id: string;
  amount: string | number;
  transaction_type: string;
  category_id: string | null;
  spending_type: string | null;
  payment_method_id: string | null;
  merchant_name: string | null;
  description: string | null;
  transaction_date: string;
  created_at: string;
};

type MonthlySummaryRow = {
  total_income: string | number | null;
  total_expense: string | number | null;
};

export type TransactionLedgerData = {
  items: TransactionItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
};

function toTransactionType(value: string): TransactionType {
  return value === "income" ? "income" : "expense";
}

function mapCategoryRow(row: CategoryRow): CategoryOption {
  return {
    id: row.id,
    name: row.name,
    transactionType: toTransactionType(row.transaction_type),
    icon: row.icon,
    color: row.color,
    isDefault: Boolean(row.is_default),
  };
}

function mapPaymentMethodRow(row: PaymentMethodRow): PaymentMethodOption {
  return {
    id: row.id,
    name: row.name,
    paymentType: row.payment_type,
    isDefault: Boolean(row.is_default),
  };
}

function mapTransactionItem(
  row: TransactionDbRow,
  categoryMap: Map<string, CategoryOption>,
  paymentMap: Map<string, PaymentMethodOption>,
): TransactionItem {
  const category = row.category_id
    ? categoryMap.get(row.category_id)
    : undefined;
  const paymentMethod = row.payment_method_id
    ? paymentMap.get(row.payment_method_id)
    : undefined;
  const type = toTransactionType(row.transaction_type);

  return {
    id: row.id,
    type,
    amount: formatAmountForInput(row.amount),
    amountCents: toCents(row.amount),
    merchantName: row.merchant_name,
    categoryId: row.category_id,
    categoryName: category?.name ?? "Uncategorized",
    categoryIcon: category?.icon ?? null,
    paymentMethodId: row.payment_method_id,
    paymentMethodName: paymentMethod?.name ?? "No payment method",
    spendingType:
      type === "expense" ? toSpendingType(row.spending_type) : null,
    description: row.description,
    date: row.transaction_date,
    createdAt: row.created_at,
  };
}

function sanitizeSearchTerm(value: string): string {
  return value
    .replace(/[%_,()"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function buildReferenceQueries(
  supabase: SupabaseServerClient,
  userId: string,
) {
  return [
    supabase
      .from("categories")
      .select("id, name, transaction_type, icon, color, is_default")
      .eq("user_id", userId)
      .order("transaction_type", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("payment_methods")
      .select("id, name, payment_type, is_default")
      .eq("user_id", userId)
      .order("name", { ascending: true }),
  ] as const;
}

function buildLedgerQuery(
  supabase: SupabaseServerClient,
  userId: string,
  filters: TransactionFilters,
  effectiveType: TransactionType | undefined,
  from: number,
  to: number,
) {
  let query = supabase
    .from("transactions")
    .select(LEDGER_COLUMNS, { count: "exact" })
    .eq("user_id", userId);

  if (effectiveType) {
    query = query.eq("transaction_type", effectiveType);
  }

  if (filters.categoryId) {
    query = query.eq("category_id", filters.categoryId);
  }

  if (filters.paymentMethodId) {
    query = query.eq("payment_method_id", filters.paymentMethodId);
  }

  if (filters.spendingType) {
    query = query.eq("spending_type", filters.spendingType);
  }

  if (filters.dateFrom) {
    query = query.gte("transaction_date", filters.dateFrom);
  }

  if (filters.dateTo) {
    query = query.lte("transaction_date", filters.dateTo);
  }

  const safeSearch = sanitizeSearchTerm(filters.search);

  if (safeSearch) {
    query = query.or(
      `merchant_name.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%`,
    );
  }

  if (filters.sort === "oldest") {
    query = query
      .order("transaction_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
  } else if (filters.sort === "highest") {
    query = query
      .order("amount", { ascending: false })
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  } else if (filters.sort === "lowest") {
    query = query
      .order("amount", { ascending: true })
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  } else {
    query = query
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  }

  return query.range(from, to);
}

/**
 * Loads the user's transaction ledger, always scoped by the server-verified
 * user id in addition to the Supabase RLS policies on the table and views.
 */
export async function getTransactionLedger(
  userId: string,
  filters: TransactionFilters,
  forcedType?: TransactionType,
): Promise<DataResult<TransactionLedgerData>> {
  try {
    const supabase = await createClient();
    const effectiveType: TransactionType | undefined =
      forcedType ?? (filters.type || undefined);
    const from = (filters.page - 1) * TRANSACTIONS_PAGE_SIZE;
    const to = from + TRANSACTIONS_PAGE_SIZE - 1;

    const [transactionsResult, categoriesResult, paymentMethodsResult] =
      await Promise.all([
        buildLedgerQuery(
          supabase,
          userId,
          filters,
          effectiveType,
          from,
          to,
        ),
        ...buildReferenceQueries(supabase, userId),
      ]);

    if (
      transactionsResult.error ||
      categoriesResult.error ||
      paymentMethodsResult.error
    ) {
      return { ok: false, error: LEDGER_LOAD_ERROR };
    }

    const categories = (
      (categoriesResult.data ?? []) as CategoryRow[]
    ).map(mapCategoryRow);
    const paymentMethods = (
      (paymentMethodsResult.data ?? []) as PaymentMethodRow[]
    ).map(mapPaymentMethodRow);

    const categoryMap = new Map(categories.map((item) => [item.id, item]));
    const paymentMap = new Map(
      paymentMethods.map((item) => [item.id, item]),
    );
    const items = ((transactionsResult.data ?? []) as TransactionDbRow[]).map(
      (row) => mapTransactionItem(row, categoryMap, paymentMap),
    );

    const total = transactionsResult.count ?? 0;
    const totalPages = Math.max(
      1,
      Math.ceil(total / TRANSACTIONS_PAGE_SIZE),
    );

    return {
      ok: true,
      data: {
        items,
        total,
        page: filters.page,
        pageSize: TRANSACTIONS_PAGE_SIZE,
        totalPages,
        categories,
        paymentMethods,
      },
    };
  } catch {
    return { ok: false, error: LEDGER_LOAD_ERROR };
  }
}

/**
 * Loads all-time income/expense totals and the five latest transactions for
 * the dashboard. Uses the RLS-safe aggregate view plus explicit user scoping.
 */
export async function getDashboardData(
  userId: string,
): Promise<DataResult<DashboardData>> {
  try {
    const supabase = await createClient();

    const [summaryResult, recentResult, categoriesResult, paymentMethodsResult] =
      await Promise.all([
        supabase
          .from("v_monthly_financial_summary")
          .select("total_income, total_expense")
          .eq("user_id", userId),
        supabase
          .from("transactions")
          .select(LEDGER_COLUMNS)
          .eq("user_id", userId)
          .order("transaction_date", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(5),
        ...buildReferenceQueries(supabase, userId),
      ]);

    if (
      summaryResult.error ||
      recentResult.error ||
      categoriesResult.error ||
      paymentMethodsResult.error
    ) {
      return { ok: false, error: DASHBOARD_LOAD_ERROR };
    }

    const summaryRows = (summaryResult.data ?? []) as MonthlySummaryRow[];
    const totalIncomeCents = summaryRows.reduce(
      (sum, row) => sum + toCents(row.total_income),
      0,
    );
    const totalExpensesCents = summaryRows.reduce(
      (sum, row) => sum + toCents(row.total_expense),
      0,
    );

    const categories = (
      (categoriesResult.data ?? []) as CategoryRow[]
    ).map(mapCategoryRow);
    const paymentMethods = (
      (paymentMethodsResult.data ?? []) as PaymentMethodRow[]
    ).map(mapPaymentMethodRow);
    const categoryMap = new Map(categories.map((item) => [item.id, item]));
    const paymentMap = new Map(
      paymentMethods.map((item) => [item.id, item]),
    );
    const recentTransactions = (
      (recentResult.data ?? []) as TransactionDbRow[]
    ).map((row) => mapTransactionItem(row, categoryMap, paymentMap));

    return {
      ok: true,
      data: {
        totalIncomeCents,
        totalExpensesCents,
        balanceCents: totalIncomeCents - totalExpensesCents,
        recentTransactions,
      },
    };
  } catch {
    return { ok: false, error: DASHBOARD_LOAD_ERROR };
  }
}

export const REFERENCE_OPTIONS_LOAD_ERROR =
  "We couldn't load your categories and payment methods right now. Please try again.";

export async function getTransactionReferenceOptions(
  userId: string,
): Promise<
  DataResult<{
    categories: CategoryOption[];
    paymentMethods: PaymentMethodOption[];
  }>
> {
  try {
    const supabase = await createClient();
    const [categoriesResult, paymentMethodsResult] = await Promise.all(
      buildReferenceQueries(supabase, userId),
    );

    if (categoriesResult.error || paymentMethodsResult.error) {
      return { ok: false, error: REFERENCE_OPTIONS_LOAD_ERROR };
    }

    const categories = (
      (categoriesResult.data ?? []) as CategoryRow[]
    ).map(mapCategoryRow);
    const paymentMethods = (
      (paymentMethodsResult.data ?? []) as PaymentMethodRow[]
    ).map(mapPaymentMethodRow);

    return {
      ok: true,
      data: {
        categories,
        paymentMethods,
      },
    };
  } catch {
    return { ok: false, error: REFERENCE_OPTIONS_LOAD_ERROR };
  }
}
