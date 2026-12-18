export type DuplicateMatchClassification = "HIGH" | "MEDIUM" | "LOW";

export type DuplicateClassification = DuplicateMatchClassification | "NONE";

export type DuplicateCheckStatus = "checked" | "insufficient_data" | "error";

export type DuplicateDetectionInput = Readonly<{
  merchantName: string | null;
  amountPaise: number | null;
  transactionDate: string | null;
  transactionReference: string | null;
  transactionType: "expense" | "income";
}>;

/**
 * Minimal read-only projection from public.transactions used strictly inside
 * server-side comparison logic. Never serialized verbatim to the client.
 */
export type DuplicateCandidateRow = Readonly<{
  id: string;
  merchantName: string | null;
  amountPaise: number;
  transactionDate: string;
  transactionType: "expense" | "income";
  transactionReference: string | null;
}>;

export type DuplicateMatch = Readonly<{
  transactionId: string;
  merchantName: string | null;
  amountPaise: number;
  transactionDate: string;
  transactionType: "expense" | "income";
  matchReasons: readonly string[];
  classification: DuplicateMatchClassification;
  score: number;
  referenceConflict: boolean;
}>;

export type DuplicateSearchMetadata = Readonly<{
  checkedCandidateCount: number;
  candidateLimitReached: boolean;
  dateToleranceDays: number;
}>;

export type DuplicateDetectionResult = Readonly<{
  status: DuplicateCheckStatus;
  classification: DuplicateClassification;
  matches: readonly DuplicateMatch[];
  warnings: readonly string[];
  searchMetadata: DuplicateSearchMetadata;
}>;
