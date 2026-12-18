"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays, CalendarRange, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  createBudgetAction,
  updateBudgetAction,
} from "@/app/actions/budgets";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  getFieldDescriptionIds,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  getBudgetPeriodDates,
} from "@/lib/budgets/dates";
import { BUDGET_PERIOD_LABELS } from "@/lib/budgets/format";
import type {
  BudgetCategoryOption,
  BudgetEditable,
  BudgetPeriod,
} from "@/lib/budgets/types";
import {
  budgetFormSchema,
  type BudgetFormField,
  type BudgetFormValues,
} from "@/lib/budgets/validation";
import { cn } from "@/lib/utils/cn";
import { BudgetMetaBadge } from "./budget-presentation";

type BudgetFormProps = {
  categories: BudgetCategoryOption[];
  today: string;
  budget?: BudgetEditable | null;
  onSuccess: () => void;
  onCancel: () => void;
};

const SAVE_FALLBACK_ERROR =
  "We couldn't save this budget right now. Please try again.";

const PERIOD_OPTIONS: ReadonlyArray<{
  value: BudgetPeriod;
  icon: typeof CalendarDays;
}> = [
  { value: "monthly", icon: CalendarRange },
  { value: "weekly", icon: CalendarDays },
];

export function BudgetForm({
  categories,
  today,
  budget = null,
  onSuccess,
  onCancel,
}: BudgetFormProps) {
  const isEditing = Boolean(budget);
  const [formError, setFormError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const defaultValues: BudgetFormValues = budget
    ? {
        categoryId: budget.categoryId,
        budgetAmount: budget.budgetAmount,
        period: budget.period,
        startDate: budget.startDate,
        endDate: budget.endDate,
      }
    : {
        categoryId: "",
        budgetAmount: "",
        period: "monthly",
        ...getBudgetPeriodDates("monthly", today),
      };

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues,
    mode: "onTouched",
  });

  const selectedPeriod = useWatch({
    control,
    name: "period",
    defaultValue: defaultValues.period,
  });
  const previousPeriodRef = useRef<BudgetPeriod>(defaultValues.period);

  useEffect(() => {
    if (previousPeriodRef.current === selectedPeriod) {
      return;
    }

    const previousPeriod = previousPeriodRef.current;
    previousPeriodRef.current = selectedPeriod;

    const previousRange = getBudgetPeriodDates(previousPeriod, today);
    const currentStart = getValues("startDate");
    const currentEnd = getValues("endDate");

    if (
      currentStart === previousRange.startDate &&
      currentEnd === previousRange.endDate
    ) {
      const nextRange = getBudgetPeriodDates(selectedPeriod, today);
      setValue("startDate", nextRange.startDate, { shouldValidate: false });
      setValue("endDate", nextRange.endDate, { shouldValidate: false });
    }
  }, [selectedPeriod, today, getValues, setValue]);

  const submitValues = async (values: BudgetFormValues) => {
    setFormError(null);

    const payload = {
      ...(budget ? { id: budget.id } : {}),
      categoryId: values.categoryId,
      budgetAmount: values.budgetAmount,
      period: values.period,
      startDate: values.startDate,
      endDate: values.endDate,
    };

    try {
      const result = budget
        ? await updateBudgetAction(payload)
        : await createBudgetAction(payload);

      if (!result.ok) {
        setFormError(result.error);

        if (result.fieldErrors) {
          for (const [field, message] of Object.entries(
            result.fieldErrors,
          )) {
            if (!message) {
              continue;
            }

            setError(field as BudgetFormField, {
              type: "server",
              message,
            });
          }
        }

        toast.error(result.error);
        return;
      }

      toast.success(isEditing ? "Budget updated." : "Budget created.");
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

  const periodError = errors.period?.message;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-4"
      aria-describedby={formError ? "budget-form-error" : undefined}
    >
      {formError ? (
        <div id="budget-form-error">
          <Alert variant="error">{formError}</Alert>
        </div>
      ) : null}

      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4 border-0 p-0">
        <legend className="sr-only">Budget details</legend>

        <Field
          label="Budget scope"
          htmlFor="budget-category"
          error={errors.categoryId?.message}
          hint="Choose Overall to cap all expenses, or target one expense category."
          action={<BudgetMetaBadge tone="accent">Expenses only</BudgetMetaBadge>}
        >
          <Select
            id="budget-category"
            data-autofocus
            disabled={isSubmitting}
            invalid={Boolean(errors.categoryId)}
            aria-describedby={getFieldDescriptionIds({
              id: "budget-category",
              error: errors.categoryId?.message,
              hint: "Choose Overall to cap all expenses, or target one expense category.",
            })}
            {...register("categoryId")}
          >
            <option value="">Overall (all expenses)</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>

        <div>
          <p className="text-sm font-medium tracking-[-0.005em] text-foreground">
            Period
          </p>
          <div
            role="radiogroup"
            aria-label="Budget period"
            className="mt-1.5 grid grid-cols-2 gap-2"
          >
            {PERIOD_OPTIONS.map(({ value, icon: Icon }) => {
              const active = selectedPeriod === value;

              return (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors focus-within:ring-4 focus-within:ring-accent/15",
                    active
                      ? "border-accent/40 bg-accent-soft text-accent-strong"
                      : "border-border bg-surface text-muted-foreground hover:bg-surface-muted",
                  )}
                >
                  <input
                    type="radio"
                    value={value}
                    className="sr-only"
                    {...register("period")}
                  />
                  <Icon className="size-4" aria-hidden="true" />
                  {BUDGET_PERIOD_LABELS[value]}
                </label>
              );
            })}
          </div>
          {periodError ? (
            <p
              role="alert"
              className="mt-1.5 text-xs leading-5 font-medium text-danger"
            >
              {periodError}
            </p>
          ) : null}
        </div>

        <Field
          label="Budget amount (INR)"
          htmlFor="budget-amount"
          error={errors.budgetAmount?.message}
          hint="Positive amount with up to 2 decimal places."
        >
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-muted-foreground"
            >
              ₹
            </span>
            <Input
              id="budget-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              className="pl-8"
              disabled={isSubmitting}
              invalid={Boolean(errors.budgetAmount)}
              aria-describedby={getFieldDescriptionIds({
                id: "budget-amount",
                error: errors.budgetAmount?.message,
                hint: "Positive amount with up to 2 decimal places.",
              })}
              {...register("budgetAmount")}
            />
          </div>
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Start date"
            htmlFor="budget-start-date"
            error={errors.startDate?.message}
          >
            <Input
              id="budget-start-date"
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              disabled={isSubmitting}
              invalid={Boolean(errors.startDate)}
              aria-describedby={getFieldDescriptionIds({
                id: "budget-start-date",
                error: errors.startDate?.message,
              })}
              {...register("startDate")}
            />
          </Field>

          <Field
            label="End date"
            htmlFor="budget-end-date"
            error={errors.endDate?.message}
          >
            <Input
              id="budget-end-date"
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              disabled={isSubmitting}
              invalid={Boolean(errors.endDate)}
              aria-describedby={getFieldDescriptionIds({
                id: "budget-end-date",
                error: errors.endDate?.message,
              })}
              {...register("endDate")}
            />
          </Field>
        </div>

        <p className="text-xs leading-5 text-muted-foreground">
          Weekly budgets default to Monday–Sunday and monthly budgets default to
          the calendar month. You can adjust both dates. Spending is always
          computed from expense transactions inside the inclusive date range.
        </p>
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
              {isEditing ? "Saving changes…" : "Creating budget…"}
            </>
          ) : (
            <>{isEditing ? "Save changes" : "Create budget"}</>
          )}
        </Button>
      </div>
    </form>
  );
}
