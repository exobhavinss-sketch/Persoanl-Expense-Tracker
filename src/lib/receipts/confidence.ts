import type {
  AmountCandidate,
  DateCandidate,
  MerchantCandidate,
  ParsedTransactionType,
  ReceiptConfidence,
  ReferenceCandidate,
} from "./types";
import { clampConfidence } from "./validation";

export function scoreAmountConfidence(
  primary: AmountCandidate | null,
  candidates: readonly AmountCandidate[],
  isAmbiguous: boolean,
): number {
  if (!primary) {
    return 0;
  }
  let base = primary.score >= 85 ? 0.96 : primary.score >= 60 ? 0.88 : 0.72;
  if (isAmbiguous || candidates.length > 2) {
    base -= 0.12;
  }
  return clampConfidence(base);
}

export function scoreDateConfidence(
  primary: DateCandidate | null,
  candidates: readonly DateCandidate[],
): number {
  if (!primary) {
    return 0;
  }
  let base = primary.score >= 85 ? 0.95 : primary.score >= 65 ? 0.88 : 0.72;
  if (primary.ambiguousDayMonth) {
    base -= 0.15;
  }
  if (candidates.length > 1) {
    base -= 0.08;
  }
  return clampConfidence(base);
}

export function scoreMerchantConfidence(
  primary: MerchantCandidate | null,
  candidates: readonly MerchantCandidate[],
): number {
  if (!primary) {
    return 0;
  }
  let base = primary.label ? 0.92 : 0.74;
  if (candidates.length > 1 && candidates[1].score >= primary.score - 10) {
    base -= 0.12;
  }
  return clampConfidence(base);
}

export function scoreReferenceConfidence(
  primary: ReferenceCandidate | null,
  candidates: readonly ReferenceCandidate[],
): number {
  if (!primary) {
    return 0;
  }
  let base = primary.score >= 92 ? 0.94 : 0.84;
  if (candidates.length > 1) {
    base -= 0.1;
  }
  return clampConfidence(base);
}

export function buildConfidenceScores(params: {
  amountPrimary: AmountCandidate | null;
  amountCandidates: readonly AmountCandidate[];
  amountAmbiguous: boolean;
  datePrimary: DateCandidate | null;
  dateCandidates: readonly DateCandidate[];
  timeConfidence: number;
  merchantPrimary: MerchantCandidate | null;
  merchantCandidates: readonly MerchantCandidate[];
  paymentMethodConfidence: number;
  referencePrimary: ReferenceCandidate | null;
  referenceCandidates: readonly ReferenceCandidate[];
  transactionType: ParsedTransactionType;
  transactionTypeConfidence: number;
}): ReceiptConfidence {
  return {
    merchant: scoreMerchantConfidence(
      params.merchantPrimary,
      params.merchantCandidates,
    ),
    amount: scoreAmountConfidence(
      params.amountPrimary,
      params.amountCandidates,
      params.amountAmbiguous,
    ),
    date: scoreDateConfidence(params.datePrimary, params.dateCandidates),
    time: clampConfidence(params.timeConfidence),
    paymentMethod: clampConfidence(params.paymentMethodConfidence),
    reference: scoreReferenceConfidence(
      params.referencePrimary,
      params.referenceCandidates,
    ),
    transactionType:
      params.transactionType === "unknown"
        ? 0
        : clampConfidence(params.transactionTypeConfidence),
  };
}
