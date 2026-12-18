import { isValidIsoDate } from "@/lib/transactions/format";
import {
  computeMerchantSimilarity,
  normalizeMerchantName,
  normalizeTransactionReference,
} from "./normalization";
import type {
  DuplicateCandidateRow,
  DuplicateClassification,
  DuplicateDetectionInput,
  DuplicateDetectionResult,
  DuplicateMatch,
  DuplicateMatchClassification,
} from "./types";

export const DEFAULT_DATE_TOLERANCE_DAYS = 1;

const CLASSIFICATION_RANK: Record<DuplicateClassification, number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
  NONE: 0,
};

function parseIsoDateUtcMs(isoDate: string | null | undefined): number | null {
  if (!isoDate || !isValidIsoDate(isoDate)) {
    return null;
  }
  const [y, m, d] = isoDate.split("-").map((part) => Number.parseInt(part, 10));
  return Date.UTC(y, m - 1, d);
}

export function getAbsoluteDateDiffDays(
  dateA: string | null | undefined,
  dateB: string | null | undefined,
): number | null {
  const msA = parseIsoDateUtcMs(dateA);
  const msB = parseIsoDateUtcMs(dateB);
  if (msA === null || msB === null) {
    return null;
  }
  return Math.round(Math.abs(msA - msB) / 86_400_000);
}

export function hasSufficientDuplicateCheckInput(
  input: DuplicateDetectionInput,
): boolean {
  const normalizedRef = normalizeTransactionReference(input.transactionReference);
  if (normalizedRef !== null) {
    return true;
  }

  const hasValidAmount =
    typeof input.amountPaise === "number" &&
    Number.isFinite(input.amountPaise) &&
    input.amountPaise > 0;
  const hasValidDate = Boolean(
    input.transactionDate && isValidIsoDate(input.transactionDate),
  );

  return hasValidAmount && hasValidDate;
}

function evaluateSingleCandidate(
  input: DuplicateDetectionInput,
  inputRef: string | null,
  inputHasMerchant: boolean,
  candidate: DuplicateCandidateRow,
  dateToleranceDays: number,
): DuplicateMatch | null {
  // Never match expenses against income transactions or vice versa.
  if (candidate.transactionType !== input.transactionType) {
    return null;
  }

  const rowRef = normalizeTransactionReference(candidate.transactionReference);
  const exactRefMatch = Boolean(inputRef && rowRef && inputRef === rowRef);
  const conflictingRefs = Boolean(inputRef && rowRef && inputRef !== rowRef);

  const exactAmountMatch =
    input.amountPaise !== null && input.amountPaise === candidate.amountPaise;
  const dayDiff = getAbsoluteDateDiffDays(
    input.transactionDate,
    candidate.transactionDate,
  );
  const rowHasMerchant = normalizeMerchantName(candidate.merchantName).length > 0;
  const bothMerchantsPresent = inputHasMerchant && rowHasMerchant;
  const merchantSim = computeMerchantSimilarity(
    input.merchantName,
    candidate.merchantName,
  );

  // 1. Exact UPI/UTR reference match (highest confidence)
  if (exactRefMatch) {
    const reasons = ["Exact transaction reference match"];
    if (exactAmountMatch) {
      reasons.push("Matching amount");
    } else if (input.amountPaise !== null) {
      reasons.push("Amount differs from record with identical reference");
    }
    if (dayDiff === 0) {
      reasons.push("Matching date");
    } else if (dayDiff === 1) {
      reasons.push("Within 1 day");
    }

    return {
      transactionId: candidate.id,
      merchantName: candidate.merchantName,
      amountPaise: candidate.amountPaise,
      transactionDate: candidate.transactionDate,
      transactionType: candidate.transactionType,
      matchReasons: reasons,
      classification: "HIGH",
      score: exactAmountMatch && dayDiff === 0 ? 100 : 94,
      referenceConflict: false,
    };
  }

  // Remaining strategies require matching exact integer-paise amounts.
  if (!exactAmountMatch) {
    return null;
  }

  if (dayDiff === null || dayDiff > dateToleranceDays) {
    return null;
  }

  // 2. Conflicting explicit references protect against false positives when two
  // separate purchases happened for the same amount on the same day.
  if (conflictingRefs) {
    if (dayDiff === 0 && (merchantSim >= 0.72 || !bothMerchantsPresent)) {
      return {
        transactionId: candidate.id,
        merchantName: candidate.merchantName,
        amountPaise: candidate.amountPaise,
        transactionDate: candidate.transactionDate,
        transactionType: candidate.transactionType,
        matchReasons: [
          "Transaction reference differs from existing record",
          "Matching amount and date",
        ],
        classification: "LOW",
        score: 35,
        referenceConflict: true,
      };
    }
    return null;
  }

  // 3. Same date checks
  if (dayDiff === 0) {
    if (merchantSim === 1) {
      return {
        transactionId: candidate.id,
        merchantName: candidate.merchantName,
        amountPaise: candidate.amountPaise,
        transactionDate: candidate.transactionDate,
        transactionType: candidate.transactionType,
        matchReasons: ["Exact merchant, amount, and date match"],
        classification: "HIGH",
        score: 92,
        referenceConflict: false,
      };
    }

    if (merchantSim >= 0.72) {
      return {
        transactionId: candidate.id,
        merchantName: candidate.merchantName,
        amountPaise: candidate.amountPaise,
        transactionDate: candidate.transactionDate,
        transactionType: candidate.transactionType,
        matchReasons: ["Similar merchant name", "Exact amount and date match"],
        classification: "MEDIUM",
        score: 78,
        referenceConflict: false,
      };
    }

    if (!bothMerchantsPresent || merchantSim >= 0.35) {
      return {
        transactionId: candidate.id,
        merchantName: candidate.merchantName,
        amountPaise: candidate.amountPaise,
        transactionDate: candidate.transactionDate,
        transactionType: candidate.transactionType,
        matchReasons: [
          "Exact amount and date with missing or uncertain merchant",
        ],
        classification: "MEDIUM",
        score: 64,
        referenceConflict: false,
      };
    }

    // Both merchants present and clearly distinct despite matching amount + date
    return {
      transactionId: candidate.id,
      merchantName: candidate.merchantName,
      amountPaise: candidate.amountPaise,
      transactionDate: candidate.transactionDate,
      transactionType: candidate.transactionType,
      matchReasons: [
        "Same amount and date, though merchant name differs",
      ],
      classification: "LOW",
      score: 28,
      referenceConflict: false,
    };
  }

  // 4. Near-date tolerance (within dateToleranceDays, e.g. +-1 day)
  if (merchantSim >= 0.75) {
    return {
      transactionId: candidate.id,
      merchantName: candidate.merchantName,
      amountPaise: candidate.amountPaise,
      transactionDate: candidate.transactionDate,
      transactionType: candidate.transactionType,
      matchReasons: [
        merchantSim === 1
          ? "Matching merchant and amount within 1 day"
          : "Similar merchant and matching amount within 1 day",
      ],
      classification: "MEDIUM",
      score: merchantSim === 1 ? 72 : 66,
      referenceConflict: false,
    };
  }

  if (merchantSim >= 0.5) {
    return {
      transactionId: candidate.id,
      merchantName: candidate.merchantName,
      amountPaise: candidate.amountPaise,
      transactionDate: candidate.transactionDate,
      transactionType: candidate.transactionType,
      matchReasons: ["Partial merchant similarity and matching amount within 1 day"],
      classification: "LOW",
      score: 42,
      referenceConflict: false,
    };
  }

  return null;
}

/**
 * Pure deterministic duplicate evaluator operating on candidate rows already
 * scoped to the authenticated owner.
 */
export function evaluateDuplicateCandidates(
  input: DuplicateDetectionInput,
  candidates: readonly DuplicateCandidateRow[],
  options?: {
    candidateLimitReached?: boolean;
    dateToleranceDays?: number;
  },
): DuplicateDetectionResult {
  const dateToleranceDays =
    options?.dateToleranceDays ?? DEFAULT_DATE_TOLERANCE_DAYS;
  const candidateLimitReached = Boolean(options?.candidateLimitReached);

  if (!hasSufficientDuplicateCheckInput(input)) {
    return {
      status: "insufficient_data",
      classification: "NONE",
      matches: [],
      warnings: [
        "Provide at least an amount and date, or a transaction reference, to run duplicate checking.",
      ],
      searchMetadata: {
        checkedCandidateCount: 0,
        candidateLimitReached: false,
        dateToleranceDays,
      },
    };
  }

  // Deduplicate candidate rows by transactionId
  const uniqueById = new Map<string, DuplicateCandidateRow>();
  for (const row of candidates) {
    if (!uniqueById.has(row.id)) {
      uniqueById.set(row.id, row);
    }
  }

  const dedupedCandidates = Array.from(uniqueById.values());
  const inputRef = normalizeTransactionReference(input.transactionReference);
  const inputHasMerchant = normalizeMerchantName(input.merchantName).length > 0;

  const matches: DuplicateMatch[] = [];
  for (const candidate of dedupedCandidates) {
    const evaluated = evaluateSingleCandidate(
      input,
      inputRef,
      inputHasMerchant,
      candidate,
      dateToleranceDays,
    );
    if (evaluated) {
      matches.push(evaluated);
    }
  }

  matches.sort((a, b) => {
    const rankDiff =
      CLASSIFICATION_RANK[b.classification] -
      CLASSIFICATION_RANK[a.classification];
    if (rankDiff !== 0) {
      return rankDiff;
    }
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return b.transactionDate.localeCompare(a.transactionDate);
  });

  let overall: DuplicateClassification = "NONE";
  if (matches.length > 0) {
    overall = matches[0].classification as DuplicateMatchClassification;
  }

  const warnings: string[] = [];
  if (candidateLimitReached) {
    warnings.push(
      "More than the configured candidate limit matched the search window; only the top candidate records were inspected.",
    );
  }
  if (matches.some((m) => m.referenceConflict)) {
    warnings.push(
      "A record with matching details has a different transaction reference — this may be a legitimate separate purchase.",
    );
  }

  return {
    status: "checked",
    classification: overall,
    matches,
    warnings,
    searchMetadata: {
      checkedCandidateCount: dedupedCandidates.length,
      candidateLimitReached,
      dateToleranceDays,
    },
  };
}

export type DuplicateCheckFetcher = (
  userId: string,
  input: DuplicateDetectionInput,
  dateToleranceDays: number,
) => Promise<
  | {
      ok: true;
      candidates: DuplicateCandidateRow[];
      candidateLimitReached: boolean;
    }
  | { ok: false; error: string }
>;

export function buildDuplicateErrorResult(
  warningMessage: string,
  dateToleranceDays: number = DEFAULT_DATE_TOLERANCE_DAYS,
): DuplicateDetectionResult {
  return {
    status: "error",
    classification: "NONE",
    matches: [],
    warnings: [warningMessage],
    searchMetadata: {
      checkedCandidateCount: 0,
      candidateLimitReached: false,
      dateToleranceDays,
    },
  };
}

/**
 * Runs read-only duplicate detection scoped strictly to an already verified
 * server-side userId. Supports injectable candidate fetcher for isolated unit tests.
 */
export async function detectReceiptDuplicatesForUser(
  userId: string | null | undefined,
  input: DuplicateDetectionInput,
  options?: {
    dateToleranceDays?: number;
    fetchCandidates: DuplicateCheckFetcher;
  },
): Promise<DuplicateDetectionResult> {
  const dateToleranceDays =
    options?.dateToleranceDays ?? DEFAULT_DATE_TOLERANCE_DAYS;

  if (!userId || typeof userId !== "string") {
    return buildDuplicateErrorResult(
      "Authentication required to verify duplicate transactions.",
      dateToleranceDays,
    );
  }

  if (!hasSufficientDuplicateCheckInput(input)) {
    return evaluateDuplicateCandidates(input, [], { dateToleranceDays });
  }

  if (!options?.fetchCandidates) {
    return buildDuplicateErrorResult(
      "Duplicate candidate fetcher is unavailable.",
      dateToleranceDays,
    );
  }

  const fetched = await options.fetchCandidates(userId, input, dateToleranceDays);

  if (!fetched.ok) {
    return buildDuplicateErrorResult(fetched.error, dateToleranceDays);
  }

  return evaluateDuplicateCandidates(input, fetched.candidates, {
    candidateLimitReached: fetched.candidateLimitReached,
    dateToleranceDays,
  });
}
