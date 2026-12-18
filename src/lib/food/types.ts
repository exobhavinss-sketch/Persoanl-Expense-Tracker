import type { BudgetCategoryOption, BudgetItem } from "@/lib/budgets/types";
import type { PaymentMethodOption, SpendingType } from "@/lib/transactions/types";

export const FOOD_CATEGORY_VALUES = [
  "breakfast",
  "lunch",
  "dinner",
  "snacks",
  "beverages",
  "fast_food",
  "restaurants",
  "groceries",
  "online_food",
  "street_food",
  "desserts",
  "other",
] as const;

export type FoodCategory = (typeof FOOD_CATEGORY_VALUES)[number];

export const FOOD_CATEGORY_LABELS: Readonly<Record<FoodCategory, string>> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snacks: "Snacks",
  beverages: "Beverages",
  fast_food: "Fast Food",
  restaurants: "Restaurants",
  groceries: "Groceries",
  online_food: "Online Food Orders",
  street_food: "Street Food",
  desserts: "Desserts",
  other: "Other Food Expenses",
};

export const FOOD_CATEGORY_COLORS: Readonly<Record<FoodCategory | "unspecified", string>> = {
  breakfast: "#0f9f6e",
  lunch: "#0b7c55",
  dinner: "#0f172a",
  snacks: "#d97706",
  beverages: "#0ea5e9",
  fast_food: "#ea580c",
  restaurants: "#7c3aed",
  groceries: "#16a34a",
  online_food: "#2563eb",
  street_food: "#db2777",
  desserts: "#ec4899",
  other: "#64748b",
  unspecified: "#94a3b8",
};

export const MEAL_TYPE_VALUES = [
  "breakfast",
  "lunch",
  "dinner",
  "snacks",
  "beverages",
  "other",
] as const;

export type MealType = (typeof MEAL_TYPE_VALUES)[number];

export const MEAL_TYPE_LABELS: Readonly<Record<MealType, string>> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snacks: "Snacks",
  beverages: "Beverages",
  other: "Other",
};

export const FOOD_TYPE_VALUES = [
  "homemade",
  "restaurant",
  "street_food",
  "online_delivery",
  "other",
] as const;

export type FoodType = (typeof FOOD_TYPE_VALUES)[number];

export const FOOD_TYPE_LABELS: Readonly<Record<FoodType, string>> = {
  homemade: "Homemade",
  restaurant: "Restaurant",
  street_food: "Street Food",
  online_delivery: "Online Delivery",
  other: "Other",
};

export const FOOD_DATE_PRESET_VALUES = [
  "today",
  "this_week",
  "this_month",
  "last_month",
  "last_3_months",
  "this_year",
  "all_time",
  "custom",
] as const;

export type FoodDatePreset = (typeof FOOD_DATE_PRESET_VALUES)[number];

export const FOOD_DATE_PRESET_LABELS: Readonly<Record<FoodDatePreset, string>> = {
  today: "Today",
  this_week: "This Week",
  this_month: "This Month",
  last_month: "Last Month",
  last_3_months: "Last 3 Months",
  this_year: "This Year",
  all_time: "All Time",
  custom: "Custom Range",
};

export const FOOD_SORT_VALUES = [
  "date_desc",
  "date_asc",
  "amount_desc",
  "amount_asc",
] as const;

export type FoodSortOrder = (typeof FOOD_SORT_VALUES)[number];

export type FoodDateRange = Readonly<{
  startDate: string;
  endDate: string;
}>;

export type FoodFilterState = Readonly<{
  preset: FoodDatePreset;
  from: string;
  to: string;
  search: string;
  foodCategory: FoodCategory | "all";
  mealType: MealType | "all";
  paymentMethodId: string;
  spendingType: SpendingType | "all";
  sort: FoodSortOrder;
  page: number;
  rangeError: string | null;
}>;

export type FoodTransactionDbRow = Readonly<{
  id: string;
  amount: string | number;
  transaction_type: string;
  category_id: string | null;
  spending_type: string | null;
  payment_method_id: string | null;
  merchant_name: string | null;
  description: string | null;
  transaction_date: string;
  transaction_time: string | null;
  notes: string | null;
  created_at: string;
}>;

export type FoodDetailsDbRow = Readonly<{
  id: string;
  transaction_id: string;
  transaction_type: string;
  food_category: string;
  meal_type: string | null;
  food_item: string | null;
  restaurant_name: string | null;
  food_type: string | null;
  quantity: string | number | null;
  notes: string | null;
}>;

export type FoodCategoryRecord = Readonly<{
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  isFoodCategory: boolean;
}>;

export type FoodExpenseItem = Readonly<{
  id: string;
  amount: string;
  amountCents: number;
  categoryId: string | null;
  categoryName: string;
  categoryIcon: string | null;
  paymentMethodId: string | null;
  paymentMethodName: string;
  spendingType: SpendingType;
  merchantName: string | null;
  description: string | null;
  date: string;
  time: string | null;
  txNotes: string | null;
  createdAt: string;
  hasFoodDetails: boolean;
  foodCategory: FoodCategory | null;
  foodCategoryLabel: string;
  mealType: MealType | null;
  mealTypeLabel: string;
  foodType: FoodType | null;
  foodTypeLabel: string | null;
  foodItem: string | null;
  restaurantName: string | null;
  quantity: string | null;
  foodNotes: string | null;
}>;

export type FoodExpenseEditable = Readonly<{
  id: string;
  amount: string;
  categoryId: string;
  paymentMethodId: string;
  spendingType: "need" | "want" | "";
  transactionDate: string;
  transactionTime: string;
  restaurantName: string;
  foodCategory: FoodCategory;
  mealType: MealType;
  foodType: FoodType | "";
  foodItem: string;
  quantity: string;
  description: string;
  notes: string;
}>;

export type FoodSummaryMetrics = Readonly<{
  todaySpentCents: number;
  todayCount: number;
  weekSpentCents: number;
  weekCount: number;
  monthSpentCents: number;
  monthCount: number;
  rangeTotalCents: number;
  rangeCount: number;
  averageDailyCents: number;
  rangeDayCount: number;
  highestDay: Readonly<{
    date: string;
    label: string;
    spentCents: number;
    count: number;
  }> | null;
}>;

export type FoodChartPoint = Readonly<{
  key: string;
  label: string;
  fullLabel: string;
  spentCents: number;
  count: number;
}>;

export type FoodCategoryBreakdownItem = Readonly<{
  key: FoodCategory | "unspecified";
  label: string;
  color: string;
  spentCents: number;
  count: number;
  percentage: number;
}>;

export type MealBreakdownItem = Readonly<{
  key: MealType | "unspecified";
  label: string;
  spentCents: number;
  count: number;
  averageCents: number;
  percentage: number;
}>;

export type FoodInsightItem = Readonly<{
  id: string;
  title: string;
  description: string;
  detail: string;
  tone: "neutral" | "positive" | "warning";
}>;

export type FoodBudgetOverview = Readonly<{
  activeBudgets: BudgetItem[];
  historicalBudgets: BudgetItem[];
  foodCategoriesForBudget: BudgetCategoryOption[];
}>;

export type FoodPageData = Readonly<{
  today: string;
  timezone: string;
  resolvedRange: FoodDateRange;
  periodLabel: string;
  filters: FoodFilterState;
  summary: FoodSummaryMetrics;
  dailySeries: FoodChartPoint[];
  weeklySeries: FoodChartPoint[];
  monthlySeries: FoodChartPoint[];
  categoryBreakdown: FoodCategoryBreakdownItem[];
  mealBreakdown: MealBreakdownItem[];
  insights: FoodInsightItem[];
  budgetOverview: FoodBudgetOverview;
  history: Readonly<{
    items: FoodExpenseItem[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }>;
  foodCategories: FoodCategoryRecord[];
  paymentMethods: PaymentMethodOption[];
  defaultCategoryId: string;
  groceriesCategoryId: string | null;
}>;
