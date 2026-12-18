import type { Metadata } from "next";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ReceiptHistoryList } from "@/components/receipts/receipt-history-list";
import { Alert } from "@/components/ui/alert";
import { requireUser } from "@/lib/auth/server";
import { getReceiptHistoryPage } from "@/lib/receipts/history-queries";

export const metadata: Metadata = {
  title: "Receipt History",
};

export const instant = false;

type ReceiptHistoryPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ReceiptHistoryPage({
  searchParams,
}: ReceiptHistoryPageProps) {
  const user = await requireUser();
  const resolved = await searchParams;
  const rawPage = Array.isArray(resolved.page)
    ? resolved.page[0]
    : resolved.page;
  const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
  const currentPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const result = await getReceiptHistoryPage(user.id, currentPage);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Receipt History"
        description="Browse saved receipt metadata, inspect temporary private previews, or remove stored images safely without deleting ledger transactions."
        actions={
          <Link
            href="/receipts"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground shadow-[0_1px_2px_rgba(12,21,18,0.03)] transition-colors hover:bg-surface-muted"
          >
            <ScanLine className="size-4" aria-hidden="true" />
            Scanner
          </Link>
        }
      />

      {!result.ok ? (
        <Alert variant="error">{result.error}</Alert>
      ) : (
        <ReceiptHistoryList
          key={`${result.data.page}:${result.data.total}:${result.data.items[0]?.id ?? "empty"}`}
          initialItems={result.data.items}
          page={result.data.page}
          totalPages={result.data.totalPages}
          totalCount={result.data.total}
        />
      )}
    </div>
  );
}
