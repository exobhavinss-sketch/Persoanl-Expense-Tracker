"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { SpendingBadge } from "@/components/transactions/transaction-presentation";
import { Button, buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  FOOD_CATEGORY_LABELS,
  FOOD_CATEGORY_VALUES,
  MEAL_TYPE_LABELS,
  MEAL_TYPE_VALUES,
  type FoodCategory,
  type FoodCategoryRecord,
  type FoodExpenseItem,
  type FoodFilterState,
  type FoodSortOrder,
  type MealType,
} from "@/lib/food/types";
import { buildFoodHref, FOOD_HISTORY_PAGE_SIZE } from "@/lib/food/validation";
import {
  formatINRFromCents,
  formatTransactionDate,
} from "@/lib/transactions/format";
import type { PaymentMethodOption, SpendingType } from "@/lib/transactions/types";
import { cn } from "@/lib/utils/cn";
import {
  DeleteFoodExpenseButton,
  EditFoodExpenseButton,
} from "./food-expense-modals";

type FoodHistorySectionProps = {
  today: string;
  items: FoodExpenseItem[];
  total: number;
  page: number;
  totalPages: number;
  filters: FoodFilterState;
  foodCategories: FoodCategoryRecord[];
  paymentMethods: PaymentMethodOption[];
  defaultCategoryId: string;
  groceriesCategoryId: string | null;
};

export function FoodHistorySection({
  today,
  items,
  total,
  page,
  totalPages,
  filters,
  foodCategories,
  paymentMethods,
  defaultCategoryId,
  groceriesCategoryId,
}: FoodHistorySectionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [searchValue, setSearchValue] = useState(filters.search);

  const navigateWith = (overrides: Partial<FoodFilterState>) => {
    const href = buildFoodHref(filters, { page: 1, ...overrides });
    startTransition(() => {
      router.push(href);
    });
  };

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    navigateWith({ search: searchValue.trim() });
  };

  const hasNarrowing =
    filters.search.length > 0 ||
    filters.foodCategory !== "all" ||
    filters.mealType !== "all" ||
    filters.paymentMethodId !== "all" ||
    filters.spendingType !== "all";

  const startIndex = total > 0 ? (page - 1) * FOOD_HISTORY_PAGE_SIZE + 1 : 0;
  const endIndex = total > 0 ? startIndex + items.length - 1 : 0;

  return (
    <section
      aria-label="Food expense history"
      className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(12,21,18,0.04)]"
    >
      <div className="space-y-4 border-b border-border px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
              Food expense history
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground" aria-live="polite">
              {total === 0
                ? "No food expenses match the selected filters"
                : `Showing ${startIndex}–${endIndex} of ${total} food expense${total === 1 ? "" : "s"}`}
            </p>
          </div>
          {isPending ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Filtering…
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <form onSubmit={handleSearchSubmit} className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="food-history-search" className="sr-only">
              Search restaurant or description
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="food-history-search"
                  type="search"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  placeholder="Search vendor, item, or description"
                  className="pl-8"
                />
              </div>
              <Button type="submit" variant="secondary" size="md">
                Search
              </Button>
            </div>
          </form>

          <div>
            <label htmlFor="food-filter-category" className="sr-only">
              Filter by food category
            </label>
            <Select
              id="food-filter-category"
              value={filters.foodCategory}
              onChange={(e) =>
                navigateWith({
                  foodCategory: e.target.value as FoodCategory | "all",
                })
              }
            >
              <option value="all">All food categories</option>
              {FOOD_CATEGORY_VALUES.map((cat) => (
                <option key={cat} value={cat}>
                  {FOOD_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="food-filter-meal" className="sr-only">
              Filter by meal type
            </label>
            <Select
              id="food-filter-meal"
              value={filters.mealType}
              onChange={(e) =>
                navigateWith({ mealType: e.target.value as MealType | "all" })
              }
            >
              <option value="all">All meals</option>
              {MEAL_TYPE_VALUES.map((meal) => (
                <option key={meal} value={meal}>
                  {MEAL_TYPE_LABELS[meal]}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="food-filter-payment" className="sr-only">
              Filter by payment method
            </label>
            <Select
              id="food-filter-payment"
              value={filters.paymentMethodId}
              onChange={(e) => navigateWith({ paymentMethodId: e.target.value })}
            >
              <option value="all">All payment methods</option>
              {paymentMethods.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex gap-2">
            <label htmlFor="food-filter-spending" className="sr-only">
              Filter by Needs or Wants
            </label>
            <Select
              id="food-filter-spending"
              value={filters.spendingType}
              onChange={(e) =>
                navigateWith({
                  spendingType: e.target.value as SpendingType | "all",
                })
              }
            >
              <option value="all">Needs &amp; Wants</option>
              <option value="need">Needs</option>
              <option value="want">Wants</option>
              <option value="unclassified">Unclassified</option>
            </Select>

            <label htmlFor="food-history-sort" className="sr-only">
              Sort order
            </label>
            <Select
              id="food-history-sort"
              value={filters.sort}
              onChange={(e) =>
                navigateWith({ sort: e.target.value as FoodSortOrder })
              }
            >
              <option value="date_desc">Newest</option>
              <option value="date_asc">Oldest</option>
              <option value="amount_desc">Highest ₹</option>
              <option value="amount_asc">Lowest ₹</option>
            </Select>
          </div>
        </div>

        {hasNarrowing ? (
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchValue("");
                navigateWith({
                  search: "",
                  foodCategory: "all",
                  mealType: "all",
                  paymentMethodId: "all",
                  spendingType: "all",
                });
              }}
              className="h-7 px-2 text-xs text-muted-foreground"
            >
              <X className="size-3" aria-hidden="true" />
              Clear history filters
            </Button>
          </div>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface-muted text-muted-foreground ring-1 ring-border">
            <UtensilsCrossed className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold tracking-[-0.015em] text-foreground">
            {hasNarrowing ? "No matching food expenses" : "No food expenses yet"}
          </h3>
          <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">
            {hasNarrowing
              ? "Try clearing a filter or widening your reporting date range."
              : "Record your first meal, coffee, or grocery purchase using Add food expense above."}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile card layout (prevents horizontal overflow at 390px) */}
          <ul className="divide-y divide-border md:hidden">
            {items.map((item) => {
              const title =
                item.restaurantName ||
                item.merchantName ||
                item.foodItem ||
                item.foodCategoryLabel;
              return (
                <li key={item.id} className="space-y-2.5 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatTransactionDate(item.date)}
                        {item.time ? ` · ${item.time.slice(0, 5)}` : ""} ·{" "}
                        {item.paymentMethodName}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                      {formatINRFromCents(item.amountCents)}
                    </p>
                  </div>

                  {item.description || item.foodItem ? (
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {[item.foodItem, item.description].filter(Boolean).join(" — ")}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {item.foodCategoryLabel}
                      </span>
                      <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">
                        {item.mealTypeLabel}
                      </span>
                      <SpendingBadge spendingType={item.spendingType} />
                    </div>
                    <div className="flex items-center gap-1">
                      <EditFoodExpenseButton
                        item={item}
                        today={today}
                        foodCategories={foodCategories}
                        paymentMethods={paymentMethods}
                        defaultCategoryId={defaultCategoryId}
                        groceriesCategoryId={groceriesCategoryId}
                      />
                      <DeleteFoodExpenseButton item={item} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Tablet/Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/50 text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Restaurant / Vendor</th>
                  <th className="px-4 py-3">Food category</th>
                  <th className="px-4 py-3">Meal</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/80">
                {items.map((item) => {
                  const title =
                    item.restaurantName ||
                    item.merchantName ||
                    item.foodItem ||
                    item.foodCategoryLabel;
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-surface-muted/35"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground tabular-nums">
                        <div>{formatTransactionDate(item.date)}</div>
                        {item.time ? (
                          <div className="text-[11px] text-muted-foreground/75">
                            {item.time.slice(0, 5)}
                          </div>
                        ) : null}
                      </td>
                      <td className="max-w-[220px] px-4 py-3">
                        <p className="truncate font-medium text-foreground">
                          {title}
                        </p>
                        {item.foodItem || item.description ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {[item.foodItem, item.description]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2.5 py-0.5 font-medium",
                            item.hasFoodDetails
                              ? "border-border bg-surface-muted text-foreground"
                              : "border-dashed border-border text-muted-foreground",
                          )}
                        >
                          {item.foodCategoryLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {item.mealTypeLabel}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {item.paymentMethodName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <SpendingBadge spendingType={item.spendingType} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-foreground tabular-nums">
                        {formatINRFromCents(item.amountCents)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <EditFoodExpenseButton
                            item={item}
                            today={today}
                            foodCategories={foodCategories}
                            paymentMethods={paymentMethods}
                            defaultCategoryId={defaultCategoryId}
                            groceriesCategoryId={groceriesCategoryId}
                          />
                          <DeleteFoodExpenseButton item={item} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-border px-4 py-3 sm:px-5">
          <p className="text-xs text-muted-foreground">
            Page <span className="font-medium text-foreground">{page}</span> of{" "}
            <span className="font-medium text-foreground">{totalPages}</span>
          </p>
          <div className="flex items-center gap-2">
            {page > 1 ? (
              <Link
                href={buildFoodHref(filters, { page: page - 1 })}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Previous
              </Link>
            ) : (
              <Button type="button" variant="secondary" size="sm" disabled>
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Previous
              </Button>
            )}
            {page < totalPages ? (
              <Link
                href={buildFoodHref(filters, { page: page + 1 })}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <Button type="button" variant="secondary" size="sm" disabled>
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
