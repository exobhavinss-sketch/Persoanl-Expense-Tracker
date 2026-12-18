"use client";

import { CheckCircle2, Loader2, RotateCcw, XCircle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export type ReceiptSavePhase =
  | "idle"
  | "validating"
  | "uploading_receipt"
  | "saving_transaction"
  | "linking_receipt"
  | "saved"
  | "failed";

type ReceiptSaveProgressProps = {
  phase: ReceiptSavePhase;
  errorMessage?: string | null;
  cleanupWarning?: string | null;
  onRetry?: () => void;
};

const STEPS: ReadonlyArray<{
  key: "uploading_receipt" | "saving_transaction" | "linking_receipt";
  label: string;
}> = [
  { key: "uploading_receipt", label: "Uploading receipt" },
  { key: "saving_transaction", label: "Saving transaction" },
  { key: "linking_receipt", label: "Linking receipt" },
];

function getStepIndex(phase: ReceiptSavePhase): number {
  switch (phase) {
    case "uploading_receipt":
      return 0;
    case "saving_transaction":
      return 1;
    case "linking_receipt":
      return 2;
    case "saved":
      return 3;
    default:
      return -1;
  }
}

export function ReceiptSaveProgress({
  phase,
  errorMessage = null,
  cleanupWarning = null,
  onRetry,
}: ReceiptSaveProgressProps) {
  if (phase === "idle") {
    return null;
  }

  if (phase === "failed") {
    return (
      <Alert variant="error">
        <div className="space-y-2.5" aria-label="Receipt save failure">
          <div className="flex items-start gap-2">
            <XCircle
              className="mt-0.5 size-4 shrink-0 text-danger"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Could not save transaction
              </p>
              <p className="text-xs leading-5">
                {errorMessage ??
                  "Saving failed. Your reviewed form values remain intact so you can retry safely."}
              </p>
              {cleanupWarning ? (
                <p className="text-xs font-medium text-danger">
                  {cleanupWarning}
                </p>
              ) : null}
            </div>
          </div>
          {onRetry ? (
            <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Retry Save Transaction
            </Button>
          ) : null}
        </div>
      </Alert>
    );
  }

  const activeIdx = getStepIndex(phase);

  return (
    <div
      role="status"
      aria-label="Receipt save progress"
      className="space-y-2.5 rounded-xl border border-border bg-surface-muted/40 p-3.5 text-xs"
    >
      <p className="font-semibold text-foreground">
        {phase === "saved"
          ? "Transaction saved & receipt linked"
          : phase === "validating"
            ? "Validating transaction & checking duplicates…"
            : STEPS[Math.max(0, Math.min(activeIdx, STEPS.length - 1))]?.label}
      </p>

      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {STEPS.map((step, idx) => {
          const completed = activeIdx > idx || phase === "saved";
          const current = activeIdx === idx && phase !== "saved";
          return (
            <li
              key={step.key}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-2.5 py-2",
                completed
                  ? "border-accent/30 bg-accent-soft/60 text-accent-strong"
                  : current
                    ? "border-accent/40 bg-surface text-foreground"
                    : "border-border bg-surface/60 text-muted-foreground",
              )}
            >
              {completed ? (
                <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              ) : current ? (
                <Loader2
                  className="size-3.5 shrink-0 animate-spin text-accent-strong"
                  aria-hidden="true"
                />
              ) : (
                <span className="inline-block size-2 rounded-full bg-border" />
              )}
              <span className="font-medium">{step.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
