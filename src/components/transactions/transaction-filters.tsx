"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  TRANSACTION_SORT_LABELS,
  TRANSACTION_SORTS,
  type TransactionFilters,
} from "@/lib/transactions/filters";
import type {
  CategoryOption,
  PaymentMethodOption,
  TransactionType,
} from "@/lib/transactions/types";

type TransactionFiltersFormProps = {
  basePath: string;
  filters: TransactionFilters;
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
  forcedType?: TransactionType;
  hasReset: boolean;
};

function FilterField({
  htmlFor,
  label,
  children,
}: {
  htmlFor: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

export function TransactionFiltersForm({
  basePath,
  filters,
  categories,
  paymentMethods,
  forcedType,
  hasReset,
}: TransactionFiltersFormProps) {
  const visibleCategories = forcedType
    ? categories.filter(
        (category) => category.transactionType === forcedType,
      )
    : categories;
  const expenseCategories = visibleCategories.filter(
    (category) => category.transactionType === "expense",
  );
  const incomeCategories = visibleCategories.filter(
    (category) => category.transactionType === "income",
  );
  const showTypeFilter = !forcedType;
  const showSpendingFilter =
    forcedType !== "income" && filters.type !== "income";

  const typeDefault = forcedType ?? filters.type;

  return (
    <form
      method="get"
      action={basePath}
      role="search"
      aria-label="Filter transactions"
      className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5"
    >
      <div className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em] text-foreground">
        <SlidersHorizontal
          className="size-4 text-accent-strong"
          strokeWidth={1.9}
          aria-hidden="true"
        />
        Filters and sorting
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <FilterField htmlFor="transaction-search" label="Search">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="transaction-search"
                name="q"
                type="search"
                maxLength={100}
                defaultValue={filters.search}
                placeholder="Search title or description"
                className="h-10 pl-9"
              />
            </div>
          </FilterField>
        </div>

        {showTypeFilter ? (
          <FilterField htmlFor="filter-type" label="Type">
            <Select
              id="filter-type"
              name="type"
              defaultValue={typeDefault}
              className="h-10"
            >
              <option value="">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </Select>
          </FilterField>
        ) : null}

        <FilterField htmlFor="filter-category" label="Category">
          <Select
            id="filter-category"
            name="category"
            defaultValue={filters.categoryId}
            className="h-10"
          >
            <option value="">All categories</option>
            {showTypeFilter && expenseCategories.length > 0 ? (
              <optgroup label="Expense categories">
                {expenseCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {showTypeFilter && incomeCategories.length > 0 ? (
              <optgroup label="Income categories">
                {incomeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {!showTypeFilter
              ? visibleCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))
              : null}
          </Select>
        </FilterField>

        <FilterField htmlFor="filter-payment" label="Payment method">
          <Select
            id="filter-payment"
            name="payment"
            defaultValue={filters.paymentMethodId}
            className="h-10"
          >
            <option value="">All payment methods</option>
            {paymentMethods.map((method) => (
              <option key={method.id} value={method.id}>
                {method.name}
              </option>
            ))}
          </Select>
        </FilterField>

        <FilterField htmlFor="filter-from" label="From date">
          <Input
            id="filter-from"
            name="from"
            type="date"
            min="2000-01-01"
            max="2100-12-31"
            defaultValue={filters.dateFrom}
            className="h-10"
          />
        </FilterField>

        <FilterField htmlFor="filter-to" label="To date">
          <Input
            id="filter-to"
            name="to"
            type="date"
            min="2000-01-01"
            max="2100-12-31"
            defaultValue={filters.dateTo}
            className="h-10"
          />
        </FilterField>

        {showSpendingFilter ? (
          <FilterField htmlFor="filter-spending" label="Needs or Wants">
            <Select
              id="filter-spending"
              name="spending"
              defaultValue={filters.spendingType}
              className="h-10"
            >
              <option value="">All classifications</option>
              <option value="need">Needs</option>
              <option value="want">Wants</option>
            </Select>
          </FilterField>
        ) : null}

        <FilterField htmlFor="filter-sort" label="Sort by">
          <Select
            id="filter-sort"
            name="sort"
            defaultValue={filters.sort}
            className="h-10"
          >
            {TRANSACTION_SORTS.map((sortOption) => (
              <option key={sortOption} value={sortOption}>
                {TRANSACTION_SORT_LABELS[sortOption]}
              </option>
            ))}
          </Select>
        </FilterField>
      </div>

      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-muted-foreground">
          All filters work together. Applying filters returns to the first page.
        </p>
        <div className="flex items-center gap-2">
          {hasReset ? (
            <Link
              href={basePath}
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Link>
          ) : null}
          <Button type="submit" size="sm">
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Apply filters
          </Button>
        </div>
      </div>
    </form>
  );
}
