export type ParsedTransactionType =
  | "expense"
  | "income"
  | "refund"
  | "unknown";

export type AmountCandidate = Readonly<{
  amount: number;
  paise: number;
  rawToken: string;
  label: string | null;
  line: string;
  score: number;
}>;

export type DateCandidate = Readonly<{
  isoDate: string;
  rawToken: string;
  label: string | null;
  ambiguousDayMonth: boolean;
  score: number;
}>;

export type MerchantCandidate = Readonly<{
  name: string;
  label: string | null;
  score: number;
}>;

export type ReferenceCandidate = Readonly<{
  reference: string;
  label: string;
  score: number;
}>;

export type ReceiptConfidence = Readonly<{
  merchant: number;
  amount: number;
  date: number;
  time: number;
  paymentMethod: number;
  reference: number;
  transactionType: number;
}>;

export type ParsedReceipt = Readonly<{
  merchantName: string | null;
  amount: number | null;
  amountPaise: number | null;
  currency: "INR";
  transactionDate: string | null;
  transactionTime: string | null;
  paymentMethodHint: string | null;
  transactionReference: string | null;
  transactionType: ParsedTransactionType;
  confidence: ReceiptConfidence;
  candidates: Readonly<{
    amounts: readonly AmountCandidate[];
    dates: readonly DateCandidate[];
    merchants: readonly MerchantCandidate[];
    references: readonly ReferenceCandidate[];
  }>;
  warnings: readonly string[];
}>;

export type SanitizedReceiptSummary = Readonly<{
  merchantName: string | null;
  amount: number | null;
  amountPaise: number | null;
  currency: "INR";
  transactionDate: string | null;
  transactionTime: string | null;
  paymentMethodHint: string | null;
  transactionReference: string | null;
  transactionType: ParsedTransactionType;
  confidence: ReceiptConfidence;
  warnings: readonly string[];
}>;
