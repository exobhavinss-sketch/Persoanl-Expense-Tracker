export type TransactionType = "income" | "expense";

export type SpendingType = "need" | "want" | "unclassified";

export type CategoryOption = Readonly<{
  id: string;
  name: string;
  transactionType: TransactionType;
  icon: string | null;
  color: string | null;
  isDefault: boolean;
}>;

export type PaymentMethodOption = Readonly<{
  id: string;
  name: string;
  paymentType: string;
  isDefault: boolean;
}>;

export type TransactionItem = Readonly<{
  id: string;
  type: TransactionType;
  amount: string;
  amountCents: number;
  merchantName: string | null;
  categoryId: string | null;
  categoryName: string;
  categoryIcon: string | null;
  paymentMethodId: string | null;
  paymentMethodName: string;
  spendingType: SpendingType | null;
  description: string | null;
  date: string;
  createdAt: string;
}>;

export type TransactionEditable = Readonly<{
  id: string;
  type: TransactionType;
  amount: string;
  title: string;
  categoryId: string;
  paymentMethodId: string;
  spendingType: "need" | "want" | "";
  description: string;
  date: string;
}>;

export type DashboardData = Readonly<{
  totalIncomeCents: number;
  totalExpensesCents: number;
  balanceCents: number;
  recentTransactions: TransactionItem[];
}>;

export type DataResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function getTransactionTitle(
  transaction: Pick<TransactionItem, "merchantName">,
): string {
  const title = transaction.merchantName?.trim();
  return title && title.length > 0 ? title : "Untitled transaction";
}
