import type { AnalyticsPaymentMethodRow } from "@/lib/analytics/types";

export const SYNTHETIC_PAYMENT_METHODS: readonly AnalyticsPaymentMethodRow[] = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    name: "Cash",
    payment_type: "cash",
  },
  {
    id: "30000000-0000-4000-8000-000000000002",
    name: "UPI",
    payment_type: "upi",
  },
  {
    id: "30000000-0000-4000-8000-000000000003",
    name: "Google Pay",
    payment_type: "upi",
  },
  {
    id: "30000000-0000-4000-8000-000000000004",
    name: "Debit Card",
    payment_type: "debit_card",
  },
  {
    id: "30000000-0000-4000-8000-000000000005",
    name: "Credit Card",
    payment_type: "credit_card",
  },
  {
    id: "30000000-0000-4000-8000-000000000006",
    name: "Bank Transfer",
    payment_type: "bank_transfer",
  },
  {
    id: "30000000-0000-4000-8000-000000000007",
    name: "Samsung Wallet",
    payment_type: "wallet",
  },
  {
    id: "30000000-0000-4000-8000-000000000008",
    name: "Other",
    payment_type: "other",
  },
];

export const PAYMENT_METHOD_IDS = {
  cash: "30000000-0000-4000-8000-000000000001",
  upi: "30000000-0000-4000-8000-000000000002",
  googlePay: "30000000-0000-4000-8000-000000000003",
  debitCard: "30000000-0000-4000-8000-000000000004",
  creditCard: "30000000-0000-4000-8000-000000000005",
  bankTransfer: "30000000-0000-4000-8000-000000000006",
  samsungWallet: "30000000-0000-4000-8000-000000000007",
  other: "30000000-0000-4000-8000-000000000008",
} as const;
