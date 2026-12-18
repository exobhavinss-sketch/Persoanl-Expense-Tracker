"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PencilLine,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type {
  DuplicateDetectionResult,
  DuplicateMatchClassification,
} from "@/lib/receipts/duplicate-detection/types";
import {
  formatINRFromCents,
  formatTransactionDate,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";

type ReceiptDuplicateWarningProps = {
  isChecking: boolean;
  result: DuplicateDetectionResult | null;
  acknowledged: boolean;
  onAcknowledgeChange: (checked: boolean) => void;
  onReturnToEdit: () => void;
  onRecheck: () => void;
};

const MATCH_BADGE_STYLES: Record<DuplicateMatchClassification, string> = {
  HIGH: "border-danger/30 bg-danger-soft text-danger",
  MEDIUM: "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  LOW: "border-border bg-surface-muted text-foreground",
};

export function ReceiptDuplicateWarning({
  isChecking,
  result,
  acknowledged,
  onAcknowledgeChange,
  onReturnToEdit,
  onRecheck,
}: ReceiptDuplicateWarningProps) {
  if (isChecking) {
    return (
      <div
        role="status"
        aria-label="Checking duplicate transactions"
        className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5 text-xs text-foreground"
      >
        <Loader2
          className="size-4 shrink-0 animate-spin text-accent-strong"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold">
            Checking your existing transactions for possible duplicates…
          </p>
          <p className="mt-0.5 text-muted-foreground">
            Comparing edited details read-only against your transaction history.
          </p>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <Alert variant="info">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Duplicate check is ready to run on your reviewed details.</span>
          <Button type="button" variant="secondary" size="sm" onClick={onRecheck}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Check duplicates
          </Button>
        </div>
      </Alert>
    );
  }

  if (result.status === "error") {
    return (
      <Alert variant="error">
        <div className="space-y-2.5" aria-label="Duplicate check error">
          <p className="font-semibold text-foreground">
            Duplicate checking could not be completed. Please retry.
          </p>
          {result.warnings[0] ? (
            <p className="text-xs leading-5">{result.warnings[0]}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onRecheck}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Retry duplicate check
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onReturnToEdit}>
              <PencilLine className="size-3.5" aria-hidden="true" />
              Return to editing
            </Button>
          </div>
        </div>
      </Alert>
    );
  }

  if (result.status === "insufficient_data") {
    return (
      <Alert variant="info">
        <div className="space-y-2" aria-label="Insufficient duplicate data">
          <p className="font-semibold text-foreground">
            Not enough information to check for duplicates.
          </p>
          {result.warnings[0] ? (
            <p className="text-xs leading-5">{result.warnings[0]}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onReturnToEdit}>
              <PencilLine className="size-3.5" aria-hidden="true" />
              Return to editing
            </Button>
          </div>
        </div>
      </Alert>
    );
  }

  // status === "checked"
  if (result.classification === "NONE" || result.matches.length === 0) {
    return (
      <div
        aria-label="No duplicates found"
        className="flex flex-col gap-2 rounded-xl border border-accent/25 bg-accent-soft/60 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CheckCircle2
            className="mt-0.5 size-4 shrink-0 text-accent-strong"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-foreground">
              No matching transaction was found in the checked records.
            </p>
            {result.searchMetadata.candidateLimitReached ? (
              <p className="mt-1 text-muted-foreground">
                Note: The candidate query reached the search cap; review your
                ledger directly if you expect older entries.
              </p>
            ) : null}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start sm:self-center"
          onClick={onRecheck}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Re-check
        </Button>
      </div>
    );
  }

  const headline =
    result.classification === "HIGH"
      ? "Possible duplicate transaction found"
      : result.classification === "MEDIUM"
        ? "This transaction may match an existing transaction. Please review it."
        : "Some transaction details are similar to an existing record.";

  const needsAcknowledgment =
    result.classification === "HIGH" || result.classification === "MEDIUM";

  const containerStyle =
    result.classification === "HIGH"
      ? "border-danger/35 bg-danger-soft/50"
      : result.classification === "MEDIUM"
        ? "border-amber-500/35 bg-amber-500/10"
        : "border-border bg-surface-muted/45";

  return (
    <div
      role="region"
      aria-label="Duplicate transaction warning"
      className={cn("space-y-3 rounded-xl border p-3.5 text-xs", containerStyle)}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          {result.classification === "HIGH" ? (
            <ShieldAlert
              className="mt-0.5 size-4 shrink-0 text-danger"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
          )}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-foreground">{headline}</p>
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                  MATCH_BADGE_STYLES[result.classification],
                )}
              >
                {result.classification}
              </span>
            </div>
            <p className="leading-5 text-muted-foreground">
              {result.classification === "LOW"
                ? "Review the partial match details below to confirm this is a separate transaction."
                : "Compare these existing records before confirming. Legitimate purchases are never automatically blocked."}
            </p>
          </div>
        </div>

        <Button type="button" variant="ghost" size="sm" onClick={onRecheck}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Re-check
        </Button>
      </div>

      {result.warnings.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          {result.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}

      <ul className="space-y-2">
        {result.matches.map((match, idx) => (
          <li
            key={`candidate-${idx}-${match.transactionDate}-${match.amountPaise}`}
            className="rounded-lg border border-border bg-surface p-3 shadow-[0_1px_2px_rgba(12,21,18,0.03)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {match.merchantName?.trim() || "Untitled transaction"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatTransactionDate(match.transactionDate)} ·{" "}
                  {TRANSACTION_TYPE_LABELS[match.transactionType]}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  {formatINRFromCents(match.amountPaise)}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    MATCH_BADGE_STYLES[match.classification],
                  )}
                >
                  {match.classification}
                </span>
              </div>
            </div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {match.matchReasons.map((reason) => (
                <li
                  key={reason}
                  className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                >
                  {reason}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      {needsAcknowledgment ? (
        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => onAcknowledgeChange(event.target.checked)}
            className="mt-0.5 size-4 accent-accent"
          />
          <span>
            I have reviewed these matching transaction details and want to
            continue anyway (local review only — nothing is saved).
          </span>
        </label>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onReturnToEdit}>
          <PencilLine className="size-3.5" aria-hidden="true" />
          Return to editing
        </Button>
      </div>
    </div>
  );
}
