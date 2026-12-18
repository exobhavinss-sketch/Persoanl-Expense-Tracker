import { z } from "zod";
import { isValidIsoDate } from "@/lib/transactions/format";
import type { TransactionType } from "@/lib/transactions/types";

export const TRANSACTION_SORTS = [
  "newest",
  "oldest",
  "highest",
  "lowest",
] as const;

export type TransactionSort = (typeof TRANSACTION_SORTS)[number];

export const TRANSACTIONS_PAGE_SIZE = 10;

export type TransactionSpendingFilter = "need" | "want";

export type TransactionFilters = Readonly<{
  search: string;
  type: "" | TransactionType;
  categoryId: string;
  paymentMethodId: string;
  dateFrom: string;
  dateTo: string;
  spendingType: "" | TransactionSpendingFilter;
  sort: TransactionSort;
  page: number;
}>;

export type SearchParamsRecord = Record<
  string,
  string | string[] | undefined
>;

export const DEFAULT_TRANSACTION_FILTERS: TransactionFilters = {
  search: "",
  type: "",
  categoryId: "",
  paymentMethodId: "",
  dateFrom: "",
  dateTo: "",
  spendingType: "",
  sort: "newest",
  page: 1,
};

export const TRANSACTION_SORT_LABELS: Record<TransactionSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  highest: "Highest amount",
  lowest: "Lowest amount",
};

function readSingle(
  value: string | string[] | undefined,
): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function isUuid(value: string): boolean {
  return value.length > 0 && z.uuid().safeParse(value).success;
}

export function parseTransactionFilters(
  searchParams: SearchParamsRecord,
  forcedType?: TransactionType,
): TransactionFilters {
  const search = readSingle(searchParams.q).trim().slice(0, 100);

  const rawType = readSingle(searchParams.type).trim();
  const type =
    forcedType ??
    (rawType === "income" || rawType === "expense" ? rawType : "");

  const rawCategory = readSingle(searchParams.category).trim();
  const categoryId = isUuid(rawCategory) ? rawCategory : "";

  const rawPayment = readSingle(searchParams.payment).trim();
  const paymentMethodId = isUuid(rawPayment) ? rawPayment : "";

  const rawFrom = readSingle(searchParams.from).trim();
  const dateFrom = isValidIsoDate(rawFrom) ? rawFrom : "";

  const rawTo = readSingle(searchParams.to).trim();
  const dateTo = isValidIsoDate(rawTo) ? rawTo : "";

  const rawSpending = readSingle(searchParams.spending).trim();
  const spendingType: "" | TransactionSpendingFilter =
    type === "income"
      ? ""
      : rawSpending === "need" || rawSpending === "want"
        ? rawSpending
        : "";

  const rawSort = readSingle(searchParams.sort).trim();
  const sort: TransactionSort = (
    TRANSACTION_SORTS as readonly string[]
  ).includes(rawSort)
    ? (rawSort as TransactionSort)
    : "newest";

  const rawPage = Number.parseInt(readSingle(searchParams.page), 10);
  const page =
    Number.isFinite(rawPage) && rawPage >= 1 && rawPage <= 100_000
      ? rawPage
      : 1;

  return {
    search,
    type,
    categoryId,
    paymentMethodId,
    dateFrom,
    dateTo,
    spendingType,
    sort,
    page,
  };
}

export function buildTransactionsHref(
  basePath: string,
  filters: TransactionFilters,
  options: { forcedType?: TransactionType; page?: number } = {},
): string {
  const params = new URLSearchParams();
  const { forcedType } = options;

  if (filters.search) {
    params.set("q", filters.search);
  }

  if (!forcedType && filters.type) {
    params.set("type", filters.type);
  }

  if (filters.categoryId) {
    params.set("category", filters.categoryId);
  }

  if (filters.paymentMethodId) {
    params.set("payment", filters.paymentMethodId);
  }

  if (filters.dateFrom) {
    params.set("from", filters.dateFrom);
  }

  if (filters.dateTo) {
    params.set("to", filters.dateTo);
  }

  if (filters.spendingType) {
    params.set("spending", filters.spendingType);
  }

  if (filters.sort !== "newest") {
    params.set("sort", filters.sort);
  }

  const page = options.page ?? filters.page;

  if (page > 1) {
    params.set("page", String(page));
  }

  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function hasNarrowingFilters(
  filters: TransactionFilters,
  forcedType?: TransactionType,
): boolean {
  return Boolean(
    filters.search ||
      (!forcedType && filters.type) ||
      filters.categoryId ||
      filters.paymentMethodId ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.spendingType,
  );
}

export function hasResettableQuery(
  filters: TransactionFilters,
  forcedType?: TransactionType,
): boolean {
  return hasNarrowingFilters(filters, forcedType) || filters.sort !== "newest";
}
