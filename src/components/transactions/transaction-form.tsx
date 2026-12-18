"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  createTransactionAction,
  updateTransactionAction,
} from "@/app/actions/transactions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  getFieldDescriptionIds,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils/cn";
import {
  getTodayInputDate,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/transactions/format";
import type {
  CategoryOption,
  PaymentMethodOption,
  TransactionEditable,
  TransactionType,
} from "@/lib/transactions/types";
import {
  transactionFormSchema,
  type TransactionFormField,
  type TransactionFormValues,
} from "@/lib/transactions/validation";
import { TransactionTypeIcon } from "./transaction-presentation";

type TransactionFormProps = {
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
  defaultType: TransactionType;
  transaction?: TransactionEditable | null;
  onSuccess: () => void;
  onCancel: () => void;
};

const SAVE_FALLBACK_ERROR =
  "We couldn't save this transaction right now. Please try again.";

export function TransactionForm({
  categories,
  paymentMethods,
  defaultType,
  transaction = null,
  onSuccess,
  onCancel,
}: TransactionFormProps) {
  const isEditing = Boolean(transaction);
  const [formError, setFormError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const defaultValues: TransactionFormValues = transaction
    ? {
        transactionType: transaction.type,
        merchantName: transaction.title,
        amount: transaction.amount,
        categoryId: transaction.categoryId,
        paymentMethodId: transaction.paymentMethodId,
        spendingType: transaction.spendingType,
        transactionDate: transaction.date,
        description: transaction.description,
      }
    : {
        transactionType: defaultType,
        merchantName: "",
        amount: "",
        categoryId: "",
        paymentMethodId: "",
        spendingType: "",
        transactionDate: getTodayInputDate(),
        description: "",
      };

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    getValues,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues,
    mode: "onTouched",
  });

  const selectedType = useWatch({
    control,
    name: "transactionType",
    defaultValue: defaultValues.transactionType,
  });
  const descriptionValue = useWatch({
    control,
    name: "description",
    defaultValue: defaultValues.description,
  });
  const previousTypeRef = useRef<TransactionType>(selectedType);

  useEffect(() => {
    if (previousTypeRef.current === selectedType) {
      return;
    }

    previousTypeRef.current = selectedType;

    const currentCategoryId = getValues("categoryId");
    const currentCategory = categories.find(
      (category) => category.id === currentCategoryId,
    );

    if (currentCategory && currentCategory.transactionType !== selectedType) {
      setValue("categoryId", "", { shouldValidate: false });
    }

    if (selectedType === "income") {
      setValue("spendingType", "", { shouldValidate: false });
      clearErrors("spendingType");
    }
  }, [selectedType, categories, getValues, setValue, clearErrors]);

  const categoryOptions = categories.filter(
    (category) => category.transactionType === selectedType,
  );

  const submitValues = async (values: TransactionFormValues) => {
    setFormError(null);

    const payload = {
      ...(transaction ? { id: transaction.id } : {}),
      transactionType: values.transactionType,
      merchantName: values.merchantName,
      amount: values.amount,
      categoryId: values.categoryId,
      paymentMethodId: values.paymentMethodId,
      transactionDate: values.transactionDate,
      spendingType:
        values.transactionType === "expense" ? values.spendingType : "",
      description: values.description,
    };

    try {
      const result = transaction
        ? await updateTransactionAction(payload)
        : await createTransactionAction(payload);

      if (!result.ok) {
        setFormError(result.error);

        if (result.fieldErrors) {
          for (const [field, message] of Object.entries(
            result.fieldErrors,
          )) {
            if (!message) {
              continue;
            }

            if (
              field === "spendingType" &&
              values.transactionType !== "expense"
            ) {
              continue;
            }

            setError(field as TransactionFormField, {
              type: "server",
              message,
            });
          }
        }

        toast.error(result.error);
        return;
      }

      toast.success(
        isEditing ? "Transaction updated." : "Transaction added.",
      );
      onSuccess();
    } catch {
      setFormError(SAVE_FALLBACK_ERROR);
      toast.error(SAVE_FALLBACK_ERROR);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitLockRef.current) {
      return;
    }

    submitLockRef.current = true;

    void handleSubmit(submitValues)(event).finally(() => {
      submitLockRef.current = false;
    });
  };

  const descriptionError = errors.description?.message;
  const spendingTypeError = errors.spendingType?.message;
  const descriptionLength = descriptionValue?.length ?? 0;
  const isExpense = selectedType === "expense";
  const typeError = errors.transactionType?.message;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-4"
      aria-describedby={formError ? "transaction-form-error" : undefined}
    >
      {formError ? (
        <div id="transaction-form-error">
          <Alert variant="error">{formError}</Alert>
        </div>
      ) : null}

      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4 border-0 p-0">
        <legend className="sr-only">Transaction details</legend>

        <div>
          <p className="text-sm font-medium tracking-[-0.005em] text-foreground">
            Type
          </p>
          <div
            role="radiogroup"
            aria-label="Transaction type"
            className="mt-1.5 grid grid-cols-2 gap-2"
          >
            {(["expense", "income"] as const).map((typeOption) => {
              const active = selectedType === typeOption;

              return (
                <label
                  key={typeOption}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors focus-within:ring-4 focus-within:ring-accent/15",
                    active
                      ? typeOption === "income"
                        ? "border-accent/40 bg-accent-soft text-accent-strong"
                        : "border-danger/30 bg-danger-soft text-danger"
                      : "border-border bg-surface text-muted-foreground hover:bg-surface-muted",
                  )}
                >
                  <input
                    type="radio"
                    value={typeOption}
                    className="sr-only"
                    {...register("transactionType")}
                  />
                  <TransactionTypeIcon
                    type={typeOption}
                    className="size-4"
                  />
                  {TRANSACTION_TYPE_LABELS[typeOption]}
                </label>
              );
            })}
          </div>
          {typeError ? (
            <p
              role="alert"
              className="mt-1.5 text-xs leading-5 font-medium text-danger"
            >
              {typeError}
            </p>
          ) : null}
        </div>

        <Field label="Title" htmlFor="merchantName" error={errors.merchantName?.message}>
          <Input
            id="merchantName"
            type="text"
            autoComplete="off"
            placeholder="e.g. Monthly rent, Grocery run, Salary"
            data-autofocus
            disabled={isSubmitting}
            invalid={Boolean(errors.merchantName)}
            aria-describedby={getFieldDescriptionIds({
              id: "merchantName",
              error: errors.merchantName?.message,
            })}
            {...register("merchantName")}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Amount (INR)" htmlFor="amount" error={errors.amount?.message}>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-muted-foreground"
              >
                ₹
              </span>
              <Input
                id="amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                className="pl-8"
                disabled={isSubmitting}
                invalid={Boolean(errors.amount)}
                aria-describedby={getFieldDescriptionIds({
                  id: "amount",
                  error: errors.amount?.message,
                })}
                {...register("amount")}
              />
            </div>
          </Field>

          <Field
            label="Date"
            htmlFor="transactionDate"
            error={errors.transactionDate?.message}
          >
            <Input
              id="transactionDate"
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              disabled={isSubmitting}
              invalid={Boolean(errors.transactionDate)}
              aria-describedby={getFieldDescriptionIds({
                id: "transactionDate",
                error: errors.transactionDate?.message,
              })}
              {...register("transactionDate")}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Category"
            htmlFor="categoryId"
            error={errors.categoryId?.message}
          >
            <Select
              id="categoryId"
              disabled={isSubmitting}
              invalid={Boolean(errors.categoryId)}
              aria-describedby={getFieldDescriptionIds({
                id: "categoryId",
                error: errors.categoryId?.message,
              })}
              {...register("categoryId")}
            >
              <option value="">
                {categoryOptions.length > 0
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

          <Field
            label="Payment method"
            htmlFor="paymentMethodId"
            error={errors.paymentMethodId?.message}
          >
            <Select
              id="paymentMethodId"
              disabled={isSubmitting}
              invalid={Boolean(errors.paymentMethodId)}
              aria-describedby={getFieldDescriptionIds({
                id: "paymentMethodId",
                error: errors.paymentMethodId?.message,
              })}
              {...register("paymentMethodId")}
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

        {isExpense ? (
          <Field
            label="Needs or Wants"
            htmlFor="spendingType"
            error={spendingTypeError}
            hint="Required for expenses so you can see essential vs discretionary spending."
          >
            <Select
              id="spendingType"
              disabled={isSubmitting}
              invalid={Boolean(errors.spendingType)}
              aria-describedby={getFieldDescriptionIds({
                id: "spendingType",
                error: spendingTypeError,
                hint: "Required for expenses so you can see essential vs discretionary spending.",
              })}
              {...register("spendingType")}
            >
              <option value="">Select Needs or Wants</option>
              <option value="need">Needs</option>
              <option value="want">Wants</option>
            </Select>
          </Field>
        ) : null}

        <Field
          label="Description (optional)"
          htmlFor="description"
          error={descriptionError}
          hint={`Optional · ${descriptionLength}/500 characters`}
        >
          <Textarea
            id="description"
            rows={3}
            maxLength={500}
            placeholder="Add a short note about this transaction"
            disabled={isSubmitting}
            invalid={Boolean(descriptionError)}
            aria-describedby={getFieldDescriptionIds({
              id: "description",
              error: descriptionError,
              hint: "Optional note",
            })}
            {...register("description")}
          />
        </Field>
      </fieldset>

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {isEditing ? "Saving changes…" : "Adding transaction…"}
            </>
          ) : (
            <>{isEditing ? "Save changes" : "Add transaction"}</>
          )}
        </Button>
      </div>
    </form>
  );
}
