"use client";

import {
  Calendar,
  Eye,
  FileImage,
  Link2,
  Link2Off,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReceiptHistoryItem } from "@/lib/receipts/history-queries";
import {
  formatINRFromCents,
  formatTransactionDate,
} from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import { formatFileSizeLabel } from "./scanner-helpers";

type ReceiptHistoryCardProps = {
  item: ReceiptHistoryItem;
  onPreview: (item: ReceiptHistoryItem) => void;
  onDelete: (item: ReceiptHistoryItem) => void;
};

const uploadDateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatUploadDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  return Number.isNaN(date.getTime())
    ? "Unknown"
    : uploadDateFormatter.format(date);
}

const STATUS_BADGE_STYLES: Readonly<Record<string, string>> = {
  confirmed: "border-accent/25 bg-accent-soft text-accent-strong",
  completed: "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-200",
  pending: "border-amber-500/25 bg-amber-500/10 text-amber-800",
  processing: "border-amber-500/25 bg-amber-500/10 text-amber-800",
  failed: "border-danger/30 bg-danger-soft text-danger",
};

export function ReceiptHistoryCard({
  item,
  onPreview,
  onDelete,
}: ReceiptHistoryCardProps) {
  const badgeStyle =
    STATUS_BADGE_STYLES[item.extractionStatus] ??
    "border-border bg-surface-muted text-muted-foreground";

  return (
    <article className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {item.merchantName?.trim() || "Untitled receipt"}
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <FileImage className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.originalFilename}</span>
              <span aria-hidden="true">·</span>
              <span>{formatFileSizeLabel(item.fileSize)}</span>
            </p>
          </div>

          <span className="text-sm font-semibold text-foreground tabular-nums">
            {item.amountPaise !== null
              ? formatINRFromCents(item.amountPaise)
              : "—"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
              badgeStyle,
            )}
          >
            {item.extractionStatus}
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
              item.linked
                ? "border-accent/25 bg-accent-soft/60 text-accent-strong"
                : "border-border bg-surface-muted text-muted-foreground",
            )}
          >
            {item.linked ? (
              <>
                <Link2 className="size-3" aria-hidden="true" />
                Linked to transaction
              </>
            ) : (
              <>
                <Link2Off className="size-3" aria-hidden="true" />
                Unlinked
              </>
            )}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface-muted/35 px-3 py-2 text-xs">
          <div>
            <dt className="text-muted-foreground">Transaction date</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-medium text-foreground">
              <Calendar className="size-3 text-muted-foreground" aria-hidden="true" />
              {item.transactionDate
                ? formatTransactionDate(item.transactionDate)
                : "Not set"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Uploaded</dt>
            <dd className="mt-0.5 font-medium text-foreground">
              {formatUploadDate(item.createdAt)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onPreview(item)}
        >
          <Eye className="size-3.5" aria-hidden="true" />
          Preview
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-danger hover:bg-danger-soft/50 hover:text-danger"
          onClick={() => onDelete(item)}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          Delete
        </Button>
      </div>
    </article>
  );
}
