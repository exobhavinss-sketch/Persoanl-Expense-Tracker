import { getCurrentUser } from "@/lib/auth/server";
import {
  buildDuplicateErrorResult,
  DEFAULT_DATE_TOLERANCE_DAYS,
  detectReceiptDuplicatesForUser,
  type DuplicateCheckFetcher,
} from "./matching";
import { fetchDuplicateCandidateRows } from "./queries";
import type {
  DuplicateDetectionInput,
  DuplicateDetectionResult,
} from "./types";

export * from "./types";
export * from "./normalization";
export {
  buildDuplicateErrorResult,
  DEFAULT_DATE_TOLERANCE_DAYS,
  detectReceiptDuplicatesForUser,
  evaluateDuplicateCandidates,
  hasSufficientDuplicateCheckInput,
  type DuplicateCheckFetcher,
} from "./matching";

/**
 * Public server-side duplicate detection API. Always derives user identity from
 * the authenticated Supabase server session (never accepts a userId argument).
 */
export async function detectReceiptDuplicates(
  input: DuplicateDetectionInput,
  options?: {
    dateToleranceDays?: number;
    fetchCandidates?: DuplicateCheckFetcher;
  },
): Promise<DuplicateDetectionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return buildDuplicateErrorResult(
      "Your session has expired. Sign in again to check for duplicates.",
      options?.dateToleranceDays ?? DEFAULT_DATE_TOLERANCE_DAYS,
    );
  }

  return detectReceiptDuplicatesForUser(user.id, input, {
    dateToleranceDays: options?.dateToleranceDays,
    fetchCandidates: options?.fetchCandidates ?? fetchDuplicateCandidateRows,
  });
}
