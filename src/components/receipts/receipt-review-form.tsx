"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  PencilLine,
  ShieldCheck,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, getFieldDescriptionIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  getFieldReviewBadge,
  hasAmbiguousParsedAmount,
  hasAmbiguousParsedDate,
  type EditedFieldsMap,
  type FieldReviewBadge,
  type ReviewTrackableField,
} from "@/lib/receipts/review-helpers";
import {
  createReceiptReviewSchema,
  finalizeReceiptReviewValues,
  MAX_RECEIPT_NOTES_LENGTH,
  normalizeTimeToHHmm,
  parseReviewAmountToPaise,
  type ReceiptReviewValues,
  type ValidatedReceiptReview,
} from "@/lib/receipts/review-schema";
import type { ParsedReceipt } from "@/lib/receipts/types";
import {
  MAX_RECEIPT_MERCHANT_LENGTH,
  MAX_RECEIPT_REFERENCE_LENGTH,
} from "@/lib/receipts/validation";
import {
  formatINRFromCents,
  formatTransactionDate,
} from "@/lib/transactions/format";
import type {
  CategoryOption,
  PaymentMethodOption,
} from "@/lib/transactions/types";
import { cn } from "@/lib/utils/cn";

type ReceiptReviewFormProps = {
  parsed: ParsedReceipt;
  ocrConfidence: number;
  durationMs: number;
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
  initialValues: ReceiptReviewValues;
  initialEditedFields: EditedFieldsMap;
  referenceLoadError?: string | null;
  onDuplicateSensitiveChange?: () => void;
  onBackToScanner: () => void;
  onContinueToFinalReview: (payload: {
    validated: ValidatedReceiptReview;
    rawValues: ReceiptReviewValues;
    editedFields: EditedFieldsMap;
  }) => void;
};

const BADGE_STYLES: Record<FieldReviewBadge["variant"], string> = {
  high: "border-accent/25 bg-accent-soft text-accent-strong",
  medium: "border-amber-500/25 bg-amber-500/10 text-amber-800",
  low: "border-border bg-surface-muted text-foreground",
  missing: "border-border bg-surface-muted/50 text-muted-foreground",
  manually_edited:
    "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-200",
};

function FieldStatusBadge({ badge }: { badge: FieldReviewBadge }) {
  return (
    <span
      title={badge.hint}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        BADGE_STYLES[badge.variant],
      )}
    >
      {badge.variant === "manually_edited" ? (
        <PencilLine className="size-3" aria-hidden="true" />
      ) : null}
      {badge.label}
    </span>
  );
}

export function ReceiptReviewForm({
  parsed,
  ocrConfidence,
  durationMs,
  categories,
  paymentMethods,
  initialValues,
  initialEditedFields,
  referenceLoadError = null,
  onDuplicateSensitiveChange,
  onBackToScanner,
  onContinueToFinalReview,
}: ReceiptReviewFormProps) {
  const refundDetected = parsed.transactionType === "refund";
  const amountIsAmbiguous = hasAmbiguousParsedAmount(parsed);
  const dateIsAmbiguous = hasAmbiguousParsedDate(parsed);

  const [editedFields, setEditedFields] =
    useState<EditedFieldsMap>(initialEditedFields);

  const schema = useMemo(
    () =>
      createReceiptReviewSchema({
        categories,
        paymentMethods,
        refundDetected,
      }),
    [categories, paymentMethods, refundDetected],
  );

  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    clearErrors,
    formState: { errors },
  } = useForm<ReceiptReviewValues>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
    mode: "onTouched",
  });

  const watchedType = useWatch({
    control,
    name: "transactionType",
    defaultValue: initialValues.transactionType,
  });
  const watchedAmount = useWatch({
    control,
    name: "amount",
    defaultValue: initialValues.amount,
  });
  const watchedNotes = useWatch({
    control,
    name: "notes",
    defaultValue: initialValues.notes,
  });
  const watchedMerchant = useWatch({
    control,
    name: "merchantName",
    defaultValue: initialValues.merchantName,
  });
  const watchedDate = useWatch({
    control,
    name: "transactionDate",
    defaultValue: initialValues.transactionDate,
  });
  const watchedTime = useWatch({
    control,
    name: "transactionTime",
    defaultValue: initialValues.transactionTime,
  });
  const watchedPaymentMethodId = useWatch({
    control,
    name: "paymentMethodId",
    defaultValue: initialValues.paymentMethodId,
  });
  const watchedCategoryId = useWatch({
    control,
    name: "categoryId",
    defaultValue: initialValues.categoryId,
  });
  const watchedSpendingType = useWatch({
    control,
    name: "spendingType",
    defaultValue: initialValues.spendingType,
  });
  const watchedReference = useWatch({
    control,
    name: "transactionReference",
    defaultValue: initialValues.transactionReference,
  });

  const DUPLICATE_SENSITIVE_FIELDS: ReadonlySet<ReviewTrackableField> = new Set([
    "merchantName",
    "amount",
    "transactionDate",
    "transactionReference",
    "transactionType",
  ]);

  const markFieldEdited = (field: ReviewTrackableField) => {
    setEditedFields((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
    if (DUPLICATE_SENSITIVE_FIELDS.has(field)) {
      onDuplicateSensitiveChange?.();
    }
  };

  const categoryOptions = useMemo(() => {
    if (watchedType !== "expense" && watchedType !== "income") {
      return [];
    }
    return categories.filter(
      (category) => category.transactionType === watchedType,
    );
  }, [categories, watchedType]);

  const liveAmountPaise = parseReviewAmountToPaise(watchedAmount ?? "");
  const liveAmountPreview =
    liveAmountPaise !== null ? formatINRFromCents(liveAmountPaise) : null;

  const merchantFieldReg = register("merchantName", {
    onChange: () => markFieldEdited("merchantName"),
  });
  const amountFieldReg = register("amount", {
    onChange: () => markFieldEdited("amount"),
  });
  const dateFieldReg = register("transactionDate", {
    onChange: () => markFieldEdited("transactionDate"),
  });
  const timeFieldReg = register("transactionTime", {
    onChange: () => markFieldEdited("transactionTime"),
    onBlur: (event) => {
      const normalized = normalizeTimeToHHmm(event.target.value);
      if (normalized !== null && normalized !== event.target.value) {
        setValue("transactionTime", normalized, { shouldValidate: true });
      }
    },
  });
  const paymentFieldReg = register("paymentMethodId", {
    onChange: () => markFieldEdited("paymentMethodId"),
  });
  const categoryFieldReg = register("categoryId", {
    onChange: () => markFieldEdited("categoryId"),
  });
  const spendingTypeFieldReg = register("spendingType", {
    onChange: () => markFieldEdited("spendingType"),
  });
  const referenceFieldReg = register("transactionReference", {
    onChange: () => markFieldEdited("transactionReference"),
  });
  const notesFieldReg = register("notes", {
    onChange: () => markFieldEdited("notes"),
  });
  const refundConfirmReg = register("refundRepresentationConfirmed");

  const handleValidSubmit = (values: ReceiptReviewValues) => {
    const finalized = finalizeReceiptReviewValues(values);
    if (!finalized) {
      return;
    }

    onContinueToFinalReview({
      validated: finalized,
      rawValues: {
        ...values,
        transactionTime: finalized.transactionTime,
        spendingType: finalized.spendingType,
      },
      editedFields,
    });
  };

  const selectCandidateAmount = (paise: number) => {
    setValue("amount", (paise / 100).toFixed(2), {
      shouldValidate: true,
      shouldTouch: true,
    });
    markFieldEdited("amount");
  };

  const selectCandidateDate = (isoDate: string) => {
    setValue("transactionDate", isoDate, {
      shouldValidate: true,
      shouldTouch: true,
    });
    markFieldEdited("transactionDate");
  };

  const selectCandidateMerchant = (name: string) => {
    setValue("merchantName", name.slice(0, MAX_RECEIPT_MERCHANT_LENGTH), {
      shouldValidate: true,
      shouldTouch: true,
    });
    markFieldEdited("merchantName");
  };

  const selectCandidateReference = (reference: string) => {
    setValue(
      "transactionReference",
      reference.slice(0, MAX_RECEIPT_REFERENCE_LENGTH),
      {
        shouldValidate: true,
        shouldTouch: true,
      },
    );
    markFieldEdited("transactionReference");
  };

  const handleSelectType = (nextType: "expense" | "income") => {
    setValue("transactionType", nextType, {
      shouldValidate: true,
      shouldTouch: true,
    });

    const nextEdited: Partial<EditedFieldsMap> = { transactionType: true };
    const currentCategoryId = getValues("categoryId");
    if (currentCategoryId) {
      const currentCategory = categories.find(
        (category) => category.id === currentCategoryId,
      );
      if (currentCategory && currentCategory.transactionType !== nextType) {
        setValue("categoryId", "", { shouldValidate: false });
        nextEdited.categoryId = false;
      }
    }

    if (nextType !== "expense") {
      setValue("spendingType", "", { shouldValidate: false });
      clearErrors("spendingType");
      nextEdited.spendingType = false;
    }

    setEditedFields((prev) => ({ ...prev, ...nextEdited }));
    onDuplicateSensitiveChange?.();
  };

  const isExpense = watchedType === "expense";
  const notesLength = watchedNotes?.length ?? 0;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit(handleValidSubmit)(event);
      }}
      noValidate
      className="space-y-4"
      aria-label="Editable transaction review form"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          OCR engine confidence:{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {ocrConfidence.toFixed(1)}%
          </span>
        </span>
        <span className="tabular-nums">
          Processed locally in {(durationMs / 1000).toFixed(1)}s
        </span>
      </div>

      {referenceLoadError ? (
        <Alert variant="error">{referenceLoadError}</Alert>
      ) : null}

      {refundDetected ? (
        <div
          role="region"
          aria-label="Refund representation warning"
          className="space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Refund or cashback detected — explicit choice required
              </p>
              <p className="leading-5 text-muted-foreground">
                This receipt appears to describe a refund or reversal. The ledger
                only supports positive{" "}
                <span className="font-medium text-foreground">Income</span> and{" "}
                <span className="font-medium text-foreground">Expense</span>{" "}
                transactions (no separate refund type or negative expense exists):
              </p>
              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                <li>
                  <span className="font-medium text-foreground">
                    Record as Income:
                  </span>{" "}
                  increases Total Income &amp; Net Savings as a reimbursement
                  inflow.
                </li>
                <li>
                  <span className="font-medium text-foreground">
                    Record as Expense:
                  </span>{" "}
                  records a positive outflow (use only if intentionally
                  tracking an outgoing fee/charge; to reduce an original expense,
                  edit that entry in Transactions instead).
                </li>
              </ul>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-500/30 bg-surface px-3 py-2 text-xs text-foreground">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-accent"
              {...refundConfirmReg}
            />
            <span>
              I understand the accounting impact and explicitly confirm my
              selected transaction type below.
            </span>
          </label>
          {errors.refundRepresentationConfirmed?.message ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.refundRepresentationConfirmed.message}
            </p>
          ) : null}
        </div>
      ) : null}

      {parsed.warnings.length > 0 ? (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs">
          <p className="font-semibold text-foreground">Parser notices</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
            {parsed.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Transaction Type */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium tracking-[-0.005em] text-foreground">
            Transaction type
          </span>
          <FieldStatusBadge
            badge={getFieldReviewBadge({
              field: "transactionType",
              parsed,
              edited: editedFields.transactionType,
              preselectedValue:
                !refundDetected &&
                (initialValues.transactionType === "expense" ||
                  initialValues.transactionType === "income"),
            })}
          />
        </div>
        <div
          role="radiogroup"
          aria-label="Transaction type"
          className="grid grid-cols-2 gap-2"
        >
          {(["expense", "income"] as const).map((typeOption) => {
            const active = watchedType === typeOption;
            return (
              <button
                key={typeOption}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelectType(typeOption)}
                className={cn(
                  "flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/15",
                  active
                    ? typeOption === "income"
                      ? "border-accent/40 bg-accent-soft text-accent-strong"
                      : "border-danger/30 bg-danger-soft text-danger"
                    : "border-border bg-surface text-muted-foreground hover:bg-surface-muted",
                )}
              >
                {typeOption === "expense" ? "Expense" : "Income"}
              </button>
            );
          })}
        </div>
        {errors.transactionType?.message ? (
          <p role="alert" className="text-xs font-medium text-danger">
            {errors.transactionType.message}
          </p>
        ) : null}
      </div>

      {/* Merchant */}
      <Field
        label="Merchant"
        htmlFor="review-merchantName"
        error={errors.merchantName?.message}
        action={
          <FieldStatusBadge
            badge={getFieldReviewBadge({
              field: "merchantName",
              parsed,
              edited: editedFields.merchantName,
              preselectedValue: Boolean(initialValues.merchantName),
            })}
          />
        }
      >
        <Input
          id="review-merchantName"
          type="text"
          maxLength={MAX_RECEIPT_MERCHANT_LENGTH}
          autoComplete="off"
          placeholder="Enter merchant or payee name"
          invalid={Boolean(errors.merchantName)}
          aria-describedby={getFieldDescriptionIds({
            id: "review-merchantName",
            error: errors.merchantName?.message,
          })}
          {...merchantFieldReg}
        />
        {parsed.candidates.merchants.length > 1 ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Suggestions:</span>
            {parsed.candidates.merchants.map((cand) => (
              <button
                key={cand.name}
                type="button"
                onClick={() => selectCandidateMerchant(cand.name)}
                className={cn(
                  "rounded-lg border px-2 py-1 text-xs font-medium transition-colors",
                  watchedMerchant === cand.name
                    ? "border-accent/40 bg-accent-soft text-accent-strong"
                    : "border-border bg-surface-muted/40 text-foreground hover:bg-surface-muted",
                )}
              >
                {cand.name}
              </button>
            ))}
          </div>
        ) : null}
      </Field>

      {/* Amount & Date */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Field
          label="Amount (INR)"
          htmlFor="review-amount"
          error={errors.amount?.message}
          hint={
            liveAmountPreview
              ? `Formatted: ${liveAmountPreview}`
              : amountIsAmbiguous
                ? "Ambiguous amount detected — choose a candidate or enter manually."
                : "Enter INR amount with up to 2 decimal places."
          }
          action={
            <FieldStatusBadge
              badge={getFieldReviewBadge({
                field: "amount",
                parsed,
                edited: editedFields.amount,
                preselectedValue: Boolean(initialValues.amount),
              })}
            />
          }
        >
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-muted-foreground"
            >
              ₹
            </span>
            <Input
              id="review-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              className="pl-8 tabular-nums"
              invalid={Boolean(errors.amount)}
              aria-describedby={getFieldDescriptionIds({
                id: "review-amount",
                error: errors.amount?.message,
                hint: liveAmountPreview ? `Formatted: ${liveAmountPreview}` : undefined,
              })}
              {...amountFieldReg}
            />
          </div>
          {parsed.candidates.amounts.length > 1 || amountIsAmbiguous ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Candidates:</span>
              {parsed.candidates.amounts.map((cand) => (
                <button
                  key={`${cand.paise}-${cand.rawToken}`}
                  type="button"
                  onClick={() => selectCandidateAmount(cand.paise)}
                  className={cn(
                    "rounded-lg border px-2 py-1 text-xs font-medium tabular-nums transition-colors",
                    liveAmountPaise === cand.paise
                      ? "border-accent/40 bg-accent-soft text-accent-strong"
                      : "border-border bg-surface-muted/40 text-foreground hover:bg-surface-muted",
                  )}
                >
                  {formatINRFromCents(cand.paise)}
                  {cand.label ? ` (${cand.label})` : ""}
                </button>
              ))}
            </div>
          ) : null}
        </Field>

        <Field
          label="Transaction date"
          htmlFor="review-transactionDate"
          error={errors.transactionDate?.message}
          hint={
            dateIsAmbiguous
              ? "Multiple dates found — select or verify the transaction date."
              : watchedDate
                ? formatTransactionDate(watchedDate)
                : "Required — never defaults automatically."
          }
          action={
            <FieldStatusBadge
              badge={getFieldReviewBadge({
                field: "transactionDate",
                parsed,
                edited: editedFields.transactionDate,
                preselectedValue: Boolean(initialValues.transactionDate),
              })}
            />
          }
        >
          <Input
            id="review-transactionDate"
            type="date"
            min="2000-01-01"
            max="2100-12-31"
            invalid={Boolean(errors.transactionDate)}
            aria-describedby={getFieldDescriptionIds({
              id: "review-transactionDate",
              error: errors.transactionDate?.message,
            })}
            {...dateFieldReg}
          />
          {parsed.candidates.dates.length > 0 &&
          (dateIsAmbiguous || parsed.candidates.dates.length > 1) ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Detected dates:</span>
              {parsed.candidates.dates.map((cand) => (
                <button
                  key={`${cand.isoDate}-${cand.rawToken}`}
                  type="button"
                  onClick={() => selectCandidateDate(cand.isoDate)}
                  className={cn(
                    "rounded-lg border px-2 py-1 text-xs font-medium transition-colors",
                    watchedDate === cand.isoDate
                      ? "border-accent/40 bg-accent-soft text-accent-strong"
                      : "border-border bg-surface-muted/40 text-foreground hover:bg-surface-muted",
                  )}
                >
                  {formatTransactionDate(cand.isoDate)}
                </button>
              ))}
            </div>
          ) : null}
        </Field>
      </div>

      {/* Time & Payment Method */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Field
          label="Transaction time (optional)"
          htmlFor="review-transactionTime"
          error={errors.transactionTime?.message}
          hint={
            watchedTime
              ? `24-hour format: ${normalizeTimeToHHmm(watchedTime) ?? watchedTime}`
              : "Optional (HH:mm, 24-hour)"
          }
          action={
            <FieldStatusBadge
              badge={getFieldReviewBadge({
                field: "transactionTime",
                parsed,
                edited: editedFields.transactionTime,
                preselectedValue: Boolean(initialValues.transactionTime),
              })}
            />
          }
        >
          <Input
            id="review-transactionTime"
            type="time"
            invalid={Boolean(errors.transactionTime)}
            aria-describedby={getFieldDescriptionIds({
              id: "review-transactionTime",
              error: errors.transactionTime?.message,
            })}
            {...timeFieldReg}
          />
        </Field>

        <Field
          label="Payment method"
          htmlFor="review-paymentMethodId"
          error={errors.paymentMethodId?.message}
          hint={
            parsed.paymentMethodHint && !watchedPaymentMethodId
              ? `OCR payment hint: ${parsed.paymentMethodHint} — select manually`
              : parsed.paymentMethodHint
                ? `OCR payment hint: ${parsed.paymentMethodHint}`
                : "Select from your saved payment methods."
          }
          action={
            <FieldStatusBadge
              badge={getFieldReviewBadge({
                field: "paymentMethodId",
                parsed,
                edited: editedFields.paymentMethodId,
                preselectedValue: Boolean(initialValues.paymentMethodId),
              })}
            />
          }
        >
          <Select
            id="review-paymentMethodId"
            invalid={Boolean(errors.paymentMethodId)}
            aria-describedby={getFieldDescriptionIds({
              id: "review-paymentMethodId",
              error: errors.paymentMethodId?.message,
            })}
            {...paymentFieldReg}
          >
            <option value="">
              {paymentMethods.length > 0
                ? "Select a payment method"
                : "No payment methods available"}
            </option>
            {paymentMethods.map((method) => (
              <option key={method.id} value={method.id}>
                {method.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {/* Category & Needs/Wants */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Field
          label="Category"
          htmlFor="review-categoryId"
          error={errors.categoryId?.message}
          hint={
            watchedType !== "expense" && watchedType !== "income"
              ? "Select Transaction type first to view matching categories."
              : "Required — choose the best matching category."
          }
          action={
            <FieldStatusBadge
              badge={getFieldReviewBadge({
                field: "categoryId",
                parsed,
                edited: editedFields.categoryId,
                preselectedValue: Boolean(watchedCategoryId),
              })}
            />
          }
        >
          <Select
            id="review-categoryId"
            disabled={watchedType !== "expense" && watchedType !== "income"}
            invalid={Boolean(errors.categoryId)}
            aria-describedby={getFieldDescriptionIds({
              id: "review-categoryId",
              error: errors.categoryId?.message,
            })}
            {...categoryFieldReg}
          >
            <option value="">
              {watchedType !== "expense" && watchedType !== "income"
                ? "Choose transaction type first"
                : categoryOptions.length > 0
                  ? "Select a category"
                  : "No categories available"}
            </option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>

        {isExpense ? (
          <Field
            label="Needs or Wants"
            htmlFor="review-spendingType"
            error={errors.spendingType?.message}
            hint="Required for expenses."
            action={
              <FieldStatusBadge
                badge={getFieldReviewBadge({
                  field: "spendingType",
                  parsed,
                  edited: editedFields.spendingType,
                  preselectedValue: Boolean(watchedSpendingType),
                })}
              />
            }
          >
            <Select
              id="review-spendingType"
              invalid={Boolean(errors.spendingType)}
              aria-describedby={getFieldDescriptionIds({
                id: "review-spendingType",
                error: errors.spendingType?.message,
              })}
              {...spendingTypeFieldReg}
            >
              <option value="">Select Needs or Wants</option>
              <option value="need">Needs</option>
              <option value="want">Wants</option>
            </Select>
          </Field>
        ) : (
          <div className="flex items-center rounded-xl border border-dashed border-border bg-surface-muted/35 px-3.5 py-2.5 text-xs text-muted-foreground">
            {watchedType === "income"
              ? "Needs / Wants classification is hidden because Income transactions do not carry a spending classification."
              : "Needs / Wants appears automatically when Expense is selected."}
          </div>
        )}
      </div>

      {/* Reference */}
      <Field
        label="Transaction reference (optional)"
        htmlFor="review-transactionReference"
        error={errors.transactionReference?.message}
        hint={`Optional UPI/UTR or bill reference · max ${MAX_RECEIPT_REFERENCE_LENGTH} chars`}
        action={
          <FieldStatusBadge
            badge={getFieldReviewBadge({
              field: "transactionReference",
              parsed,
              edited: editedFields.transactionReference,
              preselectedValue: Boolean(initialValues.transactionReference),
            })}
          />
        }
      >
        <Input
          id="review-transactionReference"
          type="text"
          maxLength={MAX_RECEIPT_REFERENCE_LENGTH}
          autoComplete="off"
          placeholder="Optional UPI / UTR reference ID"
          invalid={Boolean(errors.transactionReference)}
          aria-describedby={getFieldDescriptionIds({
            id: "review-transactionReference",
            error: errors.transactionReference?.message,
          })}
          {...referenceFieldReg}
        />
        {parsed.candidates.references.length > 1 ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Detected refs:</span>
            {parsed.candidates.references.map((cand) => (
              <button
                key={cand.reference}
                type="button"
                onClick={() => selectCandidateReference(cand.reference)}
                className={cn(
                  "rounded-lg border px-2 py-1 text-xs font-medium transition-colors",
                  watchedReference === cand.reference
                    ? "border-accent/40 bg-accent-soft text-accent-strong"
                    : "border-border bg-surface-muted/40 text-foreground hover:bg-surface-muted",
                )}
              >
                {cand.reference}
              </button>
            ))}
          </div>
        ) : null}
      </Field>

      {/* Notes / Description */}
      <Field
        label="Notes / Description (optional)"
        htmlFor="review-notes"
        error={errors.notes?.message}
        hint={`Optional · ${notesLength}/${MAX_RECEIPT_NOTES_LENGTH} characters`}
        action={
          <FieldStatusBadge
            badge={getFieldReviewBadge({
              field: "notes",
              parsed,
              edited: editedFields.notes,
              preselectedValue: false,
            })}
          />
        }
      >
        <Textarea
          id="review-notes"
          rows={3}
          maxLength={MAX_RECEIPT_NOTES_LENGTH}
          placeholder="Add optional notes or description for this receipt"
          invalid={Boolean(errors.notes)}
          aria-describedby={getFieldDescriptionIds({
            id: "review-notes",
            error: errors.notes?.message,
          })}
          {...notesFieldReg}
        />
      </Field>

      <div className="flex items-start gap-2 rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
        <ShieldCheck
          className="mt-0.5 size-4 shrink-0 text-accent-strong"
          aria-hidden="true"
        />
        <p>
          Review and correct all extracted fields below. Nothing is uploaded or
          written to Supabase in this review step.
        </p>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="secondary"
          className="w-full sm:w-auto"
          onClick={onBackToScanner}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to scanner
        </Button>
        <Button type="submit" variant="primary" className="w-full sm:w-auto">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          Continue to Final Review
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}
