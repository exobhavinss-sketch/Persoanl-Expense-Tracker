import { z } from "zod";
import { getMonthRange, getWeekStart, isValidIsoDateString, addDays } from "@/lib/budgets/dates";
import { isValidIsoDate } from "@/lib/transactions/format";
import { transactionAmountSchema } from "@/lib/transactions/validation";
import {
  FOOD_CATEGORY_VALUES,
  FOOD_DATE_PRESET_VALUES,
  FOOD_SORT_VALUES,
  FOOD_TYPE_VALUES,
  MEAL_TYPE_VALUES,
  type FoodCategory,
  type FoodDatePreset,
  type FoodDateRange,
  type FoodFilterState,
  type FoodSortOrder,
  type MealType,
} from "./types";
import type { SpendingType } from "@/lib/transactions/types";

export const FOOD_HISTORY_PAGE_SIZE = 20;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const QUANTITY_PATTERN = /^\d{1,6}(?:\.\d{1,2})?$/;

export const foodExpenseIdSchema = z.uuid("Invalid food expense reference.");

export const foodCategorySchema = z.enum(FOOD_CATEGORY_VALUES, {
  error: "Select a valid food category.",
});

export const mealTypeSchema = z.enum(MEAL_TYPE_VALUES, {
  error: "Select a valid meal type.",
});

export const foodExpenseFormSchema = z.object({
  amount: transactionAmountSchema,
  categoryId: z.uuid("Select a Food or Groceries category."),
  foodCategory: foodCategorySchema,
  mealType: mealTypeSchema,
  foodType: z.union([z.literal(""), z.enum(FOOD_TYPE_VALUES)], {
    error: "Select a valid food source.",
  }),
  transactionDate: z
    .string({ error: "Select a transaction date." })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date.")
    .refine(isValidIsoDate, "Select a valid date.")
    .refine(
      (value) => value >= "2000-01-01" && value <= "2100-12-31",
      "Choose a date between 2000 and 2100.",
    ),
  transactionTime: z
    .string({ error: "Enter a valid time." })
    .trim()
    .refine(
      (value) => value.length === 0 || TIME_PATTERN.test(value),
      "Enter a valid time in HH:MM format.",
    ),
  restaurantName: z
    .string({ error: "Restaurant or vendor name must be 120 characters or fewer." })
    .trim()
    .max(120, "Restaurant or vendor name must be 120 characters or fewer."),
  foodItem: z
    .string({ error: "Food item must be 160 characters or fewer." })
    .trim()
    .max(160, "Food item must be 160 characters or fewer."),
  quantity: z
    .string({ error: "Enter a valid quantity." })
    .trim()
    .refine(
      (value) =>
        value.length === 0 ||
        (QUANTITY_PATTERN.test(value) && Number(value) > 0 && Number(value) <= 999999.99),
      "Quantity must be a positive number up to 999,999.99.",
    ),
  paymentMethodId: z.uuid("Select a payment method."),
  spendingType: z.enum(["need", "want"], {
    error: "Choose Needs or Wants.",
  }),
  description: z
    .string({ error: "Description must be 500 characters or fewer." })
    .trim()
    .max(500, "Description must be 500 characters or fewer."),
  notes: z
    .string({ error: "Notes must be 1,000 characters or fewer." })
    .trim()
    .max(1000, "Notes must be 1,000 characters or fewer."),
});

export type FoodExpenseFormValues = z.infer<typeof foodExpenseFormSchema>;
export type FoodExpenseFormField = keyof FoodExpenseFormValues;
export type FoodExpenseFieldErrors = Partial<
  Record<FoodExpenseFormField, string>
>;

const FORM_FIELDS: ReadonlySet<string> = new Set<FoodExpenseFormField>([
  "amount",
  "categoryId",
  "foodCategory",
  "mealType",
  "foodType",
  "transactionDate",
  "transactionTime",
  "restaurantName",
  "foodItem",
  "quantity",
  "paymentMethodId",
  "spendingType",
  "description",
  "notes",
]);

export function getFirstFoodValidationMessage(error: z.ZodError): string {
  return (
    error.issues[0]?.message ??
    "Please check the highlighted fields and try again."
  );
}

export function mapFoodFieldErrors(error: z.ZodError): FoodExpenseFieldErrors {
  const fieldErrors: FoodExpenseFieldErrors = {};

  for (const issue of error.issues) {
    const field = issue.path[0];
    if (
      typeof field === "string" &&
      FORM_FIELDS.has(field) &&
      !fieldErrors[field as FoodExpenseFormField]
    ) {
      fieldErrors[field as FoodExpenseFormField] = issue.message;
    }
  }

  return fieldErrors;
}

export function normalizeTimeForStorage(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
}

export function normalizeTimeForInput(raw: string | null | undefined): string {
  if (!raw) {
    return "";
  }
  return raw.slice(0, 5);
}

function readParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const value = params[key];
  if (typeof value === "string") {
    return value.trim();
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0].trim();
  }
  return "";
}

function shiftMonthsIso(monthStartIso: string, deltaMonths: number): string {
  const [yearStr, monthStr] = monthStartIso.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1 + deltaMonths;
  const target = new Date(Date.UTC(year, monthIndex, 1));
  const y = String(target.getUTCFullYear()).padStart(4, "0");
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}-01`;
}

export function resolveFoodDateRange(
  preset: FoodDatePreset,
  today: string,
  from: string,
  to: string,
  earliestDate: string | null,
): FoodDateRange {
  switch (preset) {
    case "today":
      return { startDate: today, endDate: today };
    case "this_week":
      return { startDate: getWeekStart(today), endDate: today };
    case "this_month":
      return getMonthRange(today);
    case "last_month": {
      const currentMonthStart = `${today.slice(0, 7)}-01`;
      return getMonthRange(shiftMonthsIso(currentMonthStart, -1));
    }
    case "last_3_months": {
      const currentMonthStart = `${today.slice(0, 7)}-01`;
      return {
        startDate: shiftMonthsIso(currentMonthStart, -2),
        endDate: getMonthRange(today).endDate,
      };
    }
    case "this_year":
      return { startDate: `${today.slice(0, 4)}-01-01`, endDate: `${today.slice(0, 4)}-12-31` };
    case "all_time": {
      const start =
        earliestDate && isValidIsoDateString(earliestDate) && earliestDate <= today
          ? earliestDate
          : getMonthRange(today).startDate;
      return { startDate: start, endDate: today };
    }
    case "custom":
      if (isValidIsoDateString(from) && isValidIsoDateString(to) && from <= to) {
        return { startDate: from, endDate: to };
      }
      return getMonthRange(today);
  }
}

export function parseFoodFilters(
  params: Record<string, string | string[] | undefined>,
  today: string,
): FoodFilterState {
  const rawPreset = readParam(params, "preset");
  const preset: FoodDatePreset = (FOOD_DATE_PRESET_VALUES as readonly string[]).includes(rawPreset)
    ? (rawPreset as FoodDatePreset)
    : "this_month";

  let from = readParam(params, "from");
  let to = readParam(params, "to");
  let rangeError: string | null = null;
  let effectivePreset = preset;

  if (preset === "custom") {
    if (!from || !to) {
      rangeError = "Select both a start and end date for a custom range. Showing This Month.";
      effectivePreset = "this_month";
      from = "";
      to = "";
    } else if (!isValidIsoDateString(from) || !isValidIsoDateString(to)) {
      rangeError = "Enter valid calendar dates. Showing This Month.";
      effectivePreset = "this_month";
      from = "";
      to = "";
    } else if (from > to) {
      rangeError = "Start date cannot be later than end date. Showing This Month.";
      effectivePreset = "this_month";
      from = "";
      to = "";
    }
  } else {
    const resolved = resolveFoodDateRange(preset, today, "", "", null);
    from = resolved.startDate;
    to = resolved.endDate;
  }

  const rawFoodCat = readParam(params, "foodCategory");
  const foodCategory: FoodCategory | "all" = (FOOD_CATEGORY_VALUES as readonly string[]).includes(rawFoodCat)
    ? (rawFoodCat as FoodCategory)
    : "all";

  const rawMeal = readParam(params, "mealType");
  const mealType: MealType | "all" = (MEAL_TYPE_VALUES as readonly string[]).includes(rawMeal)
    ? (rawMeal as MealType)
    : "all";

  const rawPayment = readParam(params, "paymentMethodId");
  const paymentMethodId = /^[0-9a-f-]{36}$/i.test(rawPayment) ? rawPayment : "all";

  const rawSpending = readParam(params, "spendingType");
  const spendingType: SpendingType | "all" =
    rawSpending === "need" || rawSpending === "want" || rawSpending === "unclassified"
      ? rawSpending
      : "all";

  const rawSort = readParam(params, "sort");
  const sort: FoodSortOrder = (FOOD_SORT_VALUES as readonly string[]).includes(rawSort)
    ? (rawSort as FoodSortOrder)
    : "date_desc";

  const rawPage = Number(readParam(params, "page") || "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const search = readParam(params, "search").slice(0, 100);

  if (effectivePreset !== "custom") {
    const monthRange = getMonthRange(today);
    if (!from) from = monthRange.startDate;
    if (!to) to = monthRange.endDate;
  }

  return {
    preset: effectivePreset,
    from,
    to,
    search,
    foodCategory,
    mealType,
    paymentMethodId,
    spendingType,
    sort,
    page,
    rangeError,
  };
}

export function buildFoodHref(
  filters: FoodFilterState,
  overrides: Partial<FoodFilterState> = {},
): string {
  const next: FoodFilterState = { ...filters, ...overrides };
  const params = new URLSearchParams();

  if (next.preset !== "this_month") {
    params.set("preset", next.preset);
  }
  if (next.preset === "custom" && next.from && next.to) {
    params.set("from", next.from);
    params.set("to", next.to);
  }
  if (next.search) {
    params.set("search", next.search);
  }
  if (next.foodCategory !== "all") {
    params.set("foodCategory", next.foodCategory);
  }
  if (next.mealType !== "all") {
    params.set("mealType", next.mealType);
  }
  if (next.paymentMethodId !== "all") {
    params.set("paymentMethodId", next.paymentMethodId);
  }
  if (next.spendingType !== "all") {
    params.set("spendingType", next.spendingType);
  }
  if (next.sort !== "date_desc") {
    params.set("sort", next.sort);
  }
  if (next.page > 1) {
    params.set("page", String(next.page));
  }

  const query = params.toString();
  return query ? `/food?${query}` : "/food";
}

export function getPreviousMonthRangeIso(today: string): FoodDateRange {
  const currentMonthStart = `${today.slice(0, 7)}-01`;
  return getMonthRange(shiftMonthsIso(currentMonthStart, -1));
}

export function getRecentDayIsoRange(endDate: string, days: number): FoodDateRange {
  return {
    startDate: addDays(endDate, -(days - 1)),
    endDate,
  };
}
