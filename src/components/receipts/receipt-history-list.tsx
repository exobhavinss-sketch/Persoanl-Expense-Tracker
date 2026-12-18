"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ReceiptText, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReceiptHistoryItem } from "@/lib/receipts/history-queries";
import { ReceiptDeleteDialog } from "./receipt-delete-dialog";
import { ReceiptHistoryCard } from "./receipt-history-card";
import { ReceiptPreviewDialog } from "./receipt-preview-dialog";

type ReceiptHistoryListProps = {
  initialItems: ReceiptHistoryItem[];
  page: number;
  totalPages: number;
  totalCount: number;
};

export function ReceiptHistoryList({
  initialItems,
  page,
  totalPages,
  totalCount,
}: ReceiptHistoryListProps) {
  const router = useRouter();
  const [items, setItems] = useState<ReceiptHistoryItem[]>(initialItems);
  const [previewTarget, setPreviewTarget] = useState<ReceiptHistoryItem | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<ReceiptHistoryItem | null>(
    null,
  );

  const handleDeleted = (deletedId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== deletedId));
    router.refresh();
  };

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface-muted text-muted-foreground ring-1 ring-border">
          <ReceiptText className="size-5" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-sm font-semibold text-foreground">
          No saved receipts yet
        </h2>
        <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
          Scan a receipt on the Receipt Scanner page, review the extracted
          fields, and save a transaction to see its private archive here.
        </p>
        <Link
          href="/receipts"
          className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground shadow-sm transition-colors hover:bg-accent-strong"
        >
          <ScanLine className="size-4" aria-hidden="true" />
          Open Receipt Scanner
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Showing <span className="font-semibold text-foreground">{items.length}</span>{" "}
          of <span className="font-semibold text-foreground">{totalCount}</span>{" "}
          saved receipts
        </span>
        <span>
          Page <span className="font-semibold text-foreground">{page}</span> of{" "}
          <span className="font-semibold text-foreground">{totalPages}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <ReceiptHistoryCard
            key={item.id}
            item={item}
            onPreview={setPreviewTarget}
            onDelete={setDeleteTarget}
          />
        ))}
      </div>

      {totalPages > 1 ? (
        <nav
          aria-label="Receipt history pagination"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3"
        >
          {page > 1 ? (
            <Link
              href={`/receipts/history?page=${page - 1}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-surface-muted"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              Previous
            </Link>
          ) : (
            <Button type="button" variant="secondary" size="sm" disabled>
              <ChevronLeft className="size-4" aria-hidden="true" />
              Previous
            </Button>
          )}

          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </span>

          {page < totalPages ? (
            <Link
              href={`/receipts/history?page=${page + 1}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-surface-muted"
            >
              Next
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <Button type="button" variant="secondary" size="sm" disabled>
              Next
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          )}
        </nav>
      ) : null}

      <ReceiptPreviewDialog
        open={Boolean(previewTarget)}
        receiptId={previewTarget?.id ?? null}
        filename={previewTarget?.originalFilename}
        onClose={() => setPreviewTarget(null)}
      />

      <ReceiptDeleteDialog
        open={Boolean(deleteTarget)}
        receiptId={deleteTarget?.id ?? null}
        filename={deleteTarget?.originalFilename}
        linkedToTransaction={Boolean(deleteTarget?.linked)}
        onClose={() => setDeleteTarget(null)}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
