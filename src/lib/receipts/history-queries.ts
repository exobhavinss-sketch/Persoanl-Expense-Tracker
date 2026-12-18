import { createClient } from "@/lib/supabase/server";
import { toCents } from "@/lib/transactions/format";
import type { DataResult, TransactionType } from "@/lib/transactions/types";

export const RECEIPT_HISTORY_PAGE_SIZE = 12;

export type ReceiptHistoryItem = Readonly<{
  id: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  extractionStatus: string;
  createdAt: string;
  linked: boolean;
  merchantName: string | null;
  amountPaise: number | null;
  transactionDate: string | null;
  transactionType: TransactionType | null;
}>;

export type ReceiptHistoryPageData = Readonly<{
  items: ReceiptHistoryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}>;

type ReceiptDbRow = {
  id: string;
  transaction_id: string | null;
  original_filename: string;
  mime_type: string;
  file_size: number;
  extraction_status: string;
  extracted_data: {
    merchantName?: string | null;
    amountPaise?: number | null;
    transactionDate?: string | null;
    transactionType?: string | null;
  } | null;
  created_at: string;
};

type LinkedTransactionRow = {
  id: string;
  merchant_name: string | null;
  amount: string | number;
  transaction_date: string;
  transaction_type: string;
};

const HISTORY_LOAD_ERROR =
  "We couldn't load your receipt history right now. Please try again.";

export function buildReceiptHistoryItem(
  row: ReceiptDbRow,
  linkedTxMap: ReadonlyMap<string, LinkedTransactionRow>,
): ReceiptHistoryItem {
  const tx = row.transaction_id ? linkedTxMap.get(row.transaction_id) : undefined;
  const fallbackSummary = row.extracted_data;

  return {
    id: row.id,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSize: row.file_size,
    extractionStatus: row.extraction_status,
    createdAt: row.created_at,
    linked: Boolean(tx),
    merchantName: tx?.merchant_name ?? fallbackSummary?.merchantName ?? null,
    amountPaise: tx
      ? toCents(tx.amount)
      : typeof fallbackSummary?.amountPaise === "number"
        ? fallbackSummary.amountPaise
        : null,
    transactionDate:
      tx?.transaction_date ?? fallbackSummary?.transactionDate ?? null,
    transactionType: tx
      ? tx.transaction_type === "income"
        ? "income"
        : "expense"
      : fallbackSummary?.transactionType === "income"
        ? "income"
        : fallbackSummary?.transactionType === "expense"
          ? "expense"
          : null,
  };
}

/**
 * Loads server-side paginated receipt history scoped strictly to userId.
 * Never returns raw storage paths or signed URLs in the listing payload.
 */
export async function getReceiptHistoryPage(
  userId: string,
  requestedPage: number = 1,
): Promise<DataResult<ReceiptHistoryPageData>> {
  const safePage =
    Number.isFinite(requestedPage) && requestedPage >= 1
      ? Math.floor(requestedPage)
      : 1;
  const from = (safePage - 1) * RECEIPT_HISTORY_PAGE_SIZE;
  const to = from + RECEIPT_HISTORY_PAGE_SIZE - 1;

  try {
    const supabase = await createClient();
    const { data, count, error } = await supabase
      .from("receipts")
      .select(
        "id, transaction_id, original_filename, mime_type, file_size, extraction_status, extracted_data, created_at",
        { count: "exact" },
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (error) {
      return { ok: false, error: HISTORY_LOAD_ERROR };
    }

    const receiptRows = (data ?? []) as ReceiptDbRow[];
    const txIds = Array.from(
      new Set(
        receiptRows
          .map((row) => row.transaction_id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      ),
    );

    const linkedTxMap = new Map<string, LinkedTransactionRow>();
    if (txIds.length > 0) {
      const { data: txData, error: txError } = await supabase
        .from("transactions")
        .select("id, merchant_name, amount, transaction_date, transaction_type")
        .eq("user_id", userId)
        .in("id", txIds);

      if (txError) {
        return { ok: false, error: HISTORY_LOAD_ERROR };
      }

      for (const tx of (txData ?? []) as LinkedTransactionRow[]) {
        linkedTxMap.set(tx.id, tx);
      }
    }

    const total = count ?? 0;
    const totalPages = Math.max(
      1,
      Math.ceil(total / RECEIPT_HISTORY_PAGE_SIZE),
    );

    return {
      ok: true,
      data: {
        items: receiptRows.map((row) => buildReceiptHistoryItem(row, linkedTxMap)),
        total,
        page: safePage,
        pageSize: RECEIPT_HISTORY_PAGE_SIZE,
        totalPages,
      },
    };
  } catch {
    return { ok: false, error: HISTORY_LOAD_ERROR };
  }
}
