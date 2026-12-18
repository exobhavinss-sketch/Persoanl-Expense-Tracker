import {
  AlertTriangle,
  Calendar,
  Clock,
  CreditCard,
  Hash,
  ReceiptText,
  ShieldCheck,
  Store,
  Wallet,
} from "lucide-react";
import type { ParsedReceipt } from "@/lib/receipts/types";
import {
  formatINRFromCents,
  formatTransactionDate,
} from "@/lib/transactions/format";
import { cn } from "@/lib/utils/cn";
import {
  buildScannerNotices,
  formatTransactionTypeLabel,
  getConfidenceMeta,
  type ConfidenceTier,
} from "./scanner-helpers";

type ReceiptExtractionResultsProps = {
  parsed: ParsedReceipt;
  ocrConfidence: number;
  durationMs: number;
};

const TIER_STYLES: Record<ConfidenceTier, string> = {
  high: "border-accent/25 bg-accent-soft text-accent-strong",
  medium: "border-amber-500/25 bg-amber-500/10 text-amber-800",
  low: "border-border bg-surface-muted text-foreground",
  missing: "border-border bg-surface-muted/50 text-muted-foreground",
};

function ConfidenceBadge({ score }: { score: number }) {
  const meta = getConfidenceMeta(score);
  return (
    <span
      title={meta.hint}
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        TIER_STYLES[meta.tier],
      )}
    >
      {meta.label}
    </span>
  );
}

export function ReceiptExtractionResults({
  parsed,
  ocrConfidence,
  durationMs,
}: ReceiptExtractionResultsProps) {
  const notices = buildScannerNotices(parsed);
  const amountIsAmbiguous =
    parsed.amountPaise === null && parsed.candidates.amounts.length >= 2;

  const formattedAmount =
    parsed.amountPaise !== null
      ? formatINRFromCents(parsed.amountPaise)
      : amountIsAmbiguous
        ? "Ambiguous — select manually"
        : "Not detected";

  const fields = [
    {
      label: "Merchant",
      value: parsed.merchantName ?? "Not detected",
      score: parsed.confidence.merchant,
      icon: Store,
      missing: !parsed.merchantName,
    },
    {
      label: "Amount",
      value: formattedAmount,
      score: parsed.confidence.amount,
      icon: Wallet,
      missing: parsed.amountPaise === null,
      highlight: parsed.amountPaise !== null,
    },
    {
      label: "Currency",
      value: parsed.currency,
      score: parsed.amountPaise !== null ? parsed.confidence.amount : 0,
      icon: ReceiptText,
      missing: false,
    },
    {
      label: "Transaction date",
      value: parsed.transactionDate
        ? formatTransactionDate(parsed.transactionDate)
        : "Not detected",
      score: parsed.confidence.date,
      icon: Calendar,
      missing: !parsed.transactionDate,
    },
    {
      label: "Transaction time",
      value: parsed.transactionTime ?? "Not detected",
      score: parsed.confidence.time,
      icon: Clock,
      missing: !parsed.transactionTime,
    },
    {
      label: "Payment method hint",
      value: parsed.paymentMethodHint ?? "Not detected",
      score: parsed.confidence.paymentMethod,
      icon: CreditCard,
      missing: !parsed.paymentMethodHint,
    },
    {
      label: "Transaction reference",
      value: parsed.transactionReference ?? "Not detected",
      score: parsed.confidence.reference,
      icon: Hash,
      missing: !parsed.transactionReference,
    },
    {
      label: "Transaction type",
      value: formatTransactionTypeLabel(parsed.transactionType),
      score: parsed.confidence.transactionType,
      icon: ReceiptText,
      missing: parsed.transactionType === "unknown",
    },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          OCR engine confidence:{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {ocrConfidence.toFixed(1)}%
          </span>
        </span>
        <span className="tabular-nums">Processed locally in {(durationMs / 1000).toFixed(1)}s</span>
      </div>

      <dl className="divide-y divide-border rounded-xl border border-border bg-surface">
        {fields.map((field) => {
          const Icon = field.icon;
          return (
            <div
              key={field.label}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 sm:flex-nowrap"
            >
              <dt className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground">
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{field.label}</span>
              </dt>
              <dd className="flex min-w-0 flex-wrap items-center justify-end gap-2 text-right">
                <span
                  className={cn(
                    "max-w-[220px] truncate text-sm",
                    field.missing
                      ? "text-muted-foreground"
                      : "highlight" in field && field.highlight
                        ? "font-semibold text-foreground tabular-nums"
                        : "font-medium text-foreground",
                  )}
                >
                  {field.value}
                </span>
                <ConfidenceBadge score={field.score} />
              </dd>
            </div>
          );
        })}
      </dl>

      {amountIsAmbiguous ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs">
          <p className="font-semibold text-foreground">
            Multiple final total candidates detected — review required
          </p>
          <p className="mt-1 text-muted-foreground">
            No amount was automatically selected because multiple plausible totals matched:
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {parsed.candidates.amounts.map((cand) => (
              <li
                key={`${cand.paise}-${cand.rawToken}`}
                className="rounded-lg border border-border bg-surface px-2.5 py-1 font-medium text-foreground tabular-nums"
              >
                {formatINRFromCents(cand.paise)}
                {cand.label ? ` (${cand.label})` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {parsed.candidates.dates.length > 1 ||
      parsed.candidates.merchants.length > 1 ||
      parsed.candidates.references.length > 1 ? (
        <div className="space-y-2 rounded-xl border border-border bg-surface-muted/35 p-3.5 text-xs">
          <p className="font-semibold text-foreground">Alternative candidates found</p>
          {parsed.candidates.dates.length > 1 ? (
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Dates: </span>
              {parsed.candidates.dates
                .map((d) => formatTransactionDate(d.isoDate))
                .join(" · ")}
            </p>
          ) : null}
          {parsed.candidates.merchants.length > 1 ? (
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Merchants: </span>
              {parsed.candidates.merchants.map((m) => m.name).join(" · ")}
            </p>
          ) : null}
          {parsed.candidates.references.length > 1 ? (
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">References: </span>
              {parsed.candidates.references.map((r) => r.reference).join(" · ")}
            </p>
          ) : null}
        </div>
      ) : null}

      {notices.length > 0 ? (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <AlertTriangle className="size-4 text-amber-600" aria-hidden="true" />
            <span>Warnings &amp; missing details</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex items-start gap-2 rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent-strong" aria-hidden="true" />
        <p>
          Confidence indicators are deterministic suggestions only. Local preview stage — no
          images, raw OCR text, or transactions are saved or uploaded yet.
        </p>
      </div>
    </div>
  );
}
