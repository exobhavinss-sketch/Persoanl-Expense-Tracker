"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileImage,
  FileText,
  Hash,
  History,
  PencilLine,
  ReceiptText,
  ShieldCheck,
  Store,
  Tag,
  Wallet,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { DuplicateDetectionResult } from "@/lib/receipts/duplicate-detection/types";
import {
  resolveCategoryName,
  resolvePaymentMethodName,
  type EditedFieldsMap,
  type ReviewTrackableField,
} from "@/lib/receipts/review-helpers";
import type { ValidatedReceiptReview } from "@/lib/receipts/review-schema";
import {
  formatINRFromCents,
  formatTransactionDate,
  SPENDING_TYPE_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/transactions/format";
import type {
  CategoryOption,
  PaymentMethodOption,
} from "@/lib/transactions/types";
import { ReceiptDuplicateWarning } from "./receipt-duplicate-warning";
import { ReceiptSaveButton } from "./receipt-save-button";
import {
  ReceiptSaveProgress,
  type ReceiptSavePhase,
} from "./receipt-save-progress";
import { formatFileSizeLabel } from "./scanner-helpers";

export type SavedReceiptInfo = Readonly<{
  transactionId: string;
  receiptId: string;
  alreadySaved?: boolean;
}>;

type ReceiptFinalReviewProps = {
  review: ValidatedReceiptReview;
  editedFields: EditedFieldsMap;
  refundDetected: boolean;
  attachmentFile: {
    name: string;
    size: number;
    type: string;
  };
  categories: readonly CategoryOption[];
  paymentMethods: readonly PaymentMethodOption[];
  isCheckingDuplicates: boolean;
  duplicateResult: DuplicateDetectionResult | null;
  duplicateAcknowledged: boolean;
  confirmed: boolean;
  savePhase: ReceiptSavePhase;
  saveError: string | null;
  saveCleanupWarning: string | null;
  savedInfo: SavedReceiptInfo | null;
  onAcknowledgeDuplicateChange: (checked: boolean) => void;
  onRecheckDuplicates: () => void;
  onEdit: () => void;
  onBack: () => void;
  onSave: () => void;
  onRetrySave: () => void;
  onScanAnother: () => void;
};

export function ReceiptFinalReview({
  review,
  editedFields,
  refundDetected,
  attachmentFile,
  categories,
  paymentMethods,
  isCheckingDuplicates,
  duplicateResult,
  duplicateAcknowledged,
  confirmed,
  savePhase,
  saveError,
  saveCleanupWarning,
  savedInfo,
  onAcknowledgeDuplicateChange,
  onRecheckDuplicates,
  onEdit,
  onBack,
  onSave,
  onRetrySave,
  onScanAnother,
}: ReceiptFinalReviewProps) {
  const categoryName = resolveCategoryName(review.categoryId, categories);
  const paymentMethodName = resolvePaymentMethodName(
    review.paymentMethodId,
    paymentMethods,
  );

  const isSaving =
    savePhase === "validating" ||
    savePhase === "uploading_receipt" ||
    savePhase === "saving_transaction" ||
    savePhase === "linking_receipt";

  const needsDuplicateAck =
    duplicateResult?.status === "checked" &&
    (duplicateResult.classification === "HIGH" ||
      duplicateResult.classification === "MEDIUM");

  const confirmDisabled =
    confirmed ||
    isSaving ||
    isCheckingDuplicates ||
    duplicateResult?.status === "error" ||
    (needsDuplicateAck && !duplicateAcknowledged);

  const summaryRows: Array<{
    key: ReviewTrackableField;
    label: string;
    value: string;
    icon: typeof Store;
    highlight?: boolean;
  }> = [
    {
      key: "merchantName",
      label: "Merchant",
      value: review.merchantName,
      icon: Store,
    },
    {
      key: "amount",
      label: "Amount",
      value: formatINRFromCents(review.amountPaise),
      icon: Wallet,
      highlight: true,
    },
    {
      key: "transactionDate",
      label: "Date",
      value: formatTransactionDate(review.transactionDate),
      icon: Calendar,
    },
    {
      key: "transactionTime",
      label: "Time",
      value: review.transactionTime || "Not provided",
      icon: Clock,
    },
    {
      key: "transactionType",
      label: "Transaction type",
      value: `${TRANSACTION_TYPE_LABELS[review.transactionType]}${
        refundDetected ? " (refund representation)" : ""
      }`,
      icon: ReceiptText,
    },
    {
      key: "paymentMethodId",
      label: "Payment method",
      value: paymentMethodName,
      icon: CreditCard,
    },
    {
      key: "categoryId",
      label: "Category",
      value: categoryName,
      icon: Tag,
    },
    ...(review.transactionType === "expense" &&
    (review.spendingType === "need" || review.spendingType === "want")
      ? [
          {
            key: "spendingType" as const,
            label: "Needs / Wants",
            value: SPENDING_TYPE_LABELS[review.spendingType],
            icon: ReceiptText,
          },
        ]
      : []),
    {
      key: "transactionReference",
      label: "Reference",
      value: review.transactionReference || "Not provided",
      icon: Hash,
    },
    {
      key: "notes",
      label: "Notes",
      value: review.notes || "Not provided",
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-4" aria-label="Final transaction review summary">
      <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">
          Final review
        </p>
        <p className="mt-1 leading-5">
          Verify the transaction fields, duplicate detection status, and
          attached receipt image below. Nothing is saved until you click{" "}
          <span className="font-medium text-foreground">Save Transaction</span>
          .
        </p>
      </div>

      {!confirmed ? (
        <ReceiptDuplicateWarning
          isChecking={isCheckingDuplicates}
          result={duplicateResult}
          acknowledged={duplicateAcknowledged}
          onAcknowledgeChange={onAcknowledgeDuplicateChange}
          onReturnToEdit={onEdit}
          onRecheck={onRecheckDuplicates}
        />
      ) : null}

      {!confirmed && savePhase !== "idle" ? (
        <ReceiptSaveProgress
          phase={savePhase}
          errorMessage={saveError}
          cleanupWarning={saveCleanupWarning}
          onRetry={
            needsDuplicateAck || duplicateResult?.status === "error"
              ? undefined
              : onRetrySave
          }
        />
      ) : null}

      {/* Attachment summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <FileImage className="size-4 shrink-0 text-accent-strong" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {attachmentFile.name}
            </p>
            <p className="text-muted-foreground">
              {formatFileSizeLabel(attachmentFile.size)} · {attachmentFile.type}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
          Receipt image attached
        </span>
      </div>

      <dl className="divide-y divide-border rounded-xl border border-border bg-surface">
        {summaryRows.map((row) => {
          const Icon = row.icon;
          const wasEdited = Boolean(editedFields[row.key]);
          return (
            <div
              key={row.key}
              className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 sm:flex-nowrap"
            >
              <dt className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground">
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{row.label}</span>
              </dt>
              <dd className="flex min-w-0 flex-wrap items-center justify-end gap-2 text-right">
                <span
                  className={
                    row.highlight
                      ? "text-sm font-semibold text-foreground tabular-nums"
                      : "max-w-[260px] break-words text-sm font-medium text-foreground"
                  }
                >
                  {row.value}
                </span>
                {wasEdited ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-900 dark:text-sky-200">
                    <PencilLine className="size-3" aria-hidden="true" />
                    Manually corrected
                  </span>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>

      {confirmed ? (
        <Alert variant="success">
          <div className="space-y-3" aria-label="Transaction saved successfully">
            <div className="flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-accent-strong"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">
                  {savedInfo?.alreadySaved
                    ? "Transaction was already saved"
                    : "Transaction saved & receipt linked"}
                </p>
                <p>
                  Your transaction is in your ledger and the receipt image is
                  stored privately. You can preview or delete the receipt from
                  Receipt History at any time.
                </p>
                {savedInfo ? (
                  <p className="break-all font-mono text-[11px] text-muted-foreground">
                    Transaction {savedInfo.transactionId} · Receipt{" "}
                    {savedInfo.receiptId}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/receipts/history"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted"
              >
                <History className="size-3.5" aria-hidden="true" />
                View Receipt History
              </Link>
              <Link
                href="/transactions"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted"
              >
                View Transactions
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Alert>
      ) : (
        <div className="flex items-start gap-2 rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
          <ShieldCheck
            className="mt-0.5 size-4 shrink-0 text-accent-strong"
            aria-hidden="true"
          />
          <p>
            Save Transaction validates the reviewed fields again, uploads the
            image to your private receipts bucket, creates the ledger
            transaction, and links the receipt only after you click the button.
            Raw OCR text is never stored.
          </p>
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap">
            <Button
              type="button"
              variant="secondary"
              disabled={confirmed || isSaving}
              className="w-full sm:w-auto"
              onClick={onBack}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={confirmed || isSaving}
              className="w-full sm:w-auto"
              onClick={onEdit}
            >
              <PencilLine className="size-4" aria-hidden="true" />
              Edit
            </Button>
          </div>
          {!confirmed ? (
            <ReceiptSaveButton
              isSaving={isSaving}
              disabled={confirmDisabled}
              onClick={onSave}
            />
          ) : (
            <Button
              type="button"
              variant="primary"
              onClick={onScanAnother}
            >
              Scan another receipt
            </Button>
          )}
        </div>
    </div>
  );
}
