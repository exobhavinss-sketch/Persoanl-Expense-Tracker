import { createClient } from "@/lib/supabase/server";
import { isValidIsoDate, toCents } from "@/lib/transactions/format";
import { DEFAULT_DATE_TOLERANCE_DAYS } from "./matching";
import { normalizeTransactionReference } from "./normalization";
import type { DuplicateCandidateRow, DuplicateDetectionInput } from "./types";

export const MAX_DUPLICATE_CANDIDATES = 100;
const MAX_REFERENCE_CANDIDATES = 25;

const COMPARISON_COLUMNS =
  "id, merchant_name, amount, transaction_date, transaction_type, transaction_reference";

type TransactionComparisonRow = {
  id: string;
  merchant_name: string | null;
  amount: string | number;
  transaction_date: string;
  transaction_type: string;
  transaction_reference: string | null;
};

function addIsoCalendarDays(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map((p) => Number.parseInt(p, 10));
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = String(dt.getUTCFullYear()).padStart(4, "0");
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatPaiseAsNumeric(paise: number): string {
  const whole = Math.floor(paise / 100);
  const frac = String(paise % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

function sanitizeIlikeToken(token: string): string {
  return token.replace(/[%_\\(),"']/g, "").trim();
}

function mapCandidateRow(row: TransactionComparisonRow): DuplicateCandidateRow {
  return {
    id: row.id,
    merchantName: row.merchant_name,
    amountPaise: toCents(row.amount),
    transactionDate: row.transaction_date,
    transactionType: row.transaction_type === "income" ? "income" : "expense",
    transactionReference: row.transaction_reference,
  };
}

export async function fetchDuplicateCandidateRows(
  userId: string,
  input: DuplicateDetectionInput,
  dateToleranceDays: number = DEFAULT_DATE_TOLERANCE_DAYS,
): Promise<
  | {
      ok: true;
      candidates: DuplicateCandidateRow[];
      candidateLimitReached: boolean;
    }
  | { ok: false; error: string }
> {
  if (!userId) {
    return { ok: false, error: "Authentication required." };
  }

  try {
    const supabase = await createClient();
    const normalizedRef = normalizeTransactionReference(
      input.transactionReference,
    );
    const hasValidAmount =
      typeof input.amountPaise === "number" &&
      Number.isFinite(input.amountPaise) &&
      input.amountPaise > 0;
    const hasValidDate = Boolean(
      input.transactionDate && isValidIsoDate(input.transactionDate),
    );

    const queryPromises: Array<
      PromiseLike<{
        data: TransactionComparisonRow[] | null;
        error: { message: string } | null;
      }>
    > = [];

    let ranAmountDateQuery = false;

    // 1. Targeted reference lookup (uses transactions_user_reference_idx & RLS)
    if (normalizedRef) {
      const safeToken = sanitizeIlikeToken(normalizedRef);
      if (safeToken.length >= 6) {
        queryPromises.push(
          supabase
            .from("transactions")
            .select(COMPARISON_COLUMNS)
            .eq("user_id", userId)
            .not("transaction_reference", "is", null)
            .ilike("transaction_reference", `%${safeToken}%`)
            .limit(MAX_REFERENCE_CANDIDATES),
        );
      }
    }

    // 2. Targeted amount + date-window lookup (uses transactions_user_type_date_idx & RLS)
    if (hasValidAmount && hasValidDate && input.transactionDate && input.amountPaise) {
      ranAmountDateQuery = true;
      const startDate = addIsoCalendarDays(
        input.transactionDate,
        -Math.max(0, dateToleranceDays),
      );
      const endDate = addIsoCalendarDays(
        input.transactionDate,
        Math.max(0, dateToleranceDays),
      );
      const amountDecimal = formatPaiseAsNumeric(input.amountPaise);

      queryPromises.push(
        supabase
          .from("transactions")
          .select(COMPARISON_COLUMNS)
          .eq("user_id", userId)
          .eq("transaction_type", input.transactionType)
          .eq("amount", amountDecimal)
          .gte("transaction_date", startDate)
          .lte("transaction_date", endDate)
          .order("transaction_date", { ascending: false })
          .limit(MAX_DUPLICATE_CANDIDATES),
      );
    }

    if (queryPromises.length === 0) {
      return {
        ok: true,
        candidates: [],
        candidateLimitReached: false,
      };
    }

    const results = await Promise.all(queryPromises);

    for (const res of results) {
      if (res.error) {
        return {
          ok: false,
          error: "Duplicate checking could not be completed. Please retry.",
        };
      }
    }

    const combined = new Map<string, DuplicateCandidateRow>();
    let candidateLimitReached = false;

    results.forEach((res, idx) => {
      const rows = (res.data ?? []) as TransactionComparisonRow[];
      const isAmountDateResult =
        ranAmountDateQuery && idx === results.length - 1;
      if (isAmountDateResult && rows.length >= MAX_DUPLICATE_CANDIDATES) {
        candidateLimitReached = true;
      }
      for (const row of rows) {
        if (!combined.has(row.id)) {
          combined.set(row.id, mapCandidateRow(row));
        }
      }
    });

    return {
      ok: true,
      candidates: Array.from(combined.values()),
      candidateLimitReached,
    };
  } catch {
    return {
      ok: false,
      error: "Duplicate checking could not be completed. Please retry.",
    };
  }
}
