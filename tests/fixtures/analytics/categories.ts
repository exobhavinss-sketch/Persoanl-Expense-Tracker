import type { AnalyticsCategoryRow } from "@/lib/analytics/types";

export const SYNTHETIC_CATEGORIES: readonly AnalyticsCategoryRow[] = [
  // Expense categories
  {
    id: "10000000-0000-4000-8000-000000000001",
    name: "Food & Dining",
    transaction_type: "expense",
    icon: "utensils",
    color: "#EF4444",
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    name: "Groceries",
    transaction_type: "expense",
    icon: "shopping-cart",
    color: "#22C55E",
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    name: "Transportation",
    transaction_type: "expense",
    icon: "car",
    color: "#3B82F6",
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    name: "Shopping",
    transaction_type: "expense",
    icon: "shopping-bag",
    color: "#8B5CF6",
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    name: "Entertainment",
    transaction_type: "expense",
    icon: "film",
    color: "#F59E0B",
  },
  {
    id: "10000000-0000-4000-8000-000000000006",
    name: "Education",
    transaction_type: "expense",
    icon: "graduation-cap",
    color: "#0EA5E9",
  },
  {
    id: "10000000-0000-4000-8000-000000000007",
    name: "Healthcare",
    transaction_type: "expense",
    icon: "heart-pulse",
    color: "#EC4899",
  },
  {
    id: "10000000-0000-4000-8000-000000000008",
    name: "Utilities",
    transaction_type: "expense",
    icon: "receipt-text",
    color: "#14B8A6",
  },
  {
    id: "10000000-0000-4000-8000-000000000009",
    name: "Rent",
    transaction_type: "expense",
    icon: "building-2",
    color: "#6366F1",
  },
  {
    id: "10000000-0000-4000-8000-000000000010",
    name: "Travel",
    transaction_type: "expense",
    icon: "car",
    color: "#0891B2",
  },
  {
    id: "10000000-0000-4000-8000-000000000011",
    name: "Other",
    transaction_type: "expense",
    icon: "shapes",
    color: "#64748B",
  },
  // Intentionally unused expense category (0 transactions)
  {
    id: "10000000-0000-4000-8000-000000000012",
    name: "Unused Category",
    transaction_type: "expense",
    icon: "tag",
    color: "#94A3B8",
  },
  // Income categories
  {
    id: "20000000-0000-4000-8000-000000000001",
    name: "Salary",
    transaction_type: "income",
    icon: "briefcase",
    color: "#16A34A",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    name: "Freelancing",
    transaction_type: "income",
    icon: "laptop",
    color: "#0891B2",
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    name: "Business",
    transaction_type: "income",
    icon: "building-2",
    color: "#2563EB",
  },
  {
    id: "20000000-0000-4000-8000-000000000004",
    name: "Other Income",
    transaction_type: "income",
    icon: "circle-dollar-sign",
    color: "#64748B",
  },
];

export const EXPENSE_CATEGORY_IDS = {
  food: "10000000-0000-4000-8000-000000000001",
  groceries: "10000000-0000-4000-8000-000000000002",
  transportation: "10000000-0000-4000-8000-000000000003",
  shopping: "10000000-0000-4000-8000-000000000004",
  entertainment: "10000000-0000-4000-8000-000000000005",
  education: "10000000-0000-4000-8000-000000000006",
  healthcare: "10000000-0000-4000-8000-000000000007",
  utilities: "10000000-0000-4000-8000-000000000008",
  rent: "10000000-0000-4000-8000-000000000009",
  travel: "10000000-0000-4000-8000-000000000010",
  other: "10000000-0000-4000-8000-000000000011",
  unused: "10000000-0000-4000-8000-000000000012",
} as const;

export const INCOME_CATEGORY_IDS = {
  salary: "20000000-0000-4000-8000-000000000001",
  freelancing: "20000000-0000-4000-8000-000000000002",
  business: "20000000-0000-4000-8000-000000000003",
  otherIncome: "20000000-0000-4000-8000-000000000004",
} as const;
