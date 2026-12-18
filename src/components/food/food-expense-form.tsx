"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  createFoodExpenseAction,
  updateFoodExpenseAction,
} from "@/app/actions/food";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, getFieldDescriptionIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  FOOD_CATEGORY_LABELS,
  FOOD_CATEGORY_VALUES,
  FOOD_TYPE_LABELS,
  FOOD_TYPE_VALUES,
  MEAL_TYPE_LABELS,
  MEAL_TYPE_VALUES,
  type FoodCategoryRecord,
  type FoodExpenseEditable,
} from "@/lib/food/types";
import {
  foodExpenseFormSchema,
  type FoodExpenseFormField,
  type FoodExpenseFormValues,
} from "@/lib/food/validation";
import type { PaymentMethodOption } from "@/lib/transactions/types";
import { cn } from "@/lib/utils/cn";

type FoodExpenseFormProps = {
  today: string;
  foodCategories: FoodCategoryRecord[];
  paymentMethods: PaymentMethodOption[];
  defaultCategoryId: string;
  groceriesCategoryId: string | null;
  expense?: FoodExpenseEditable | null;
  onSuccess: () => void;
  onCancel: () => void;
};

const SAVE_FALLBACK_ERROR =
  "We couldn't save this food expense right now. Please try again.";

export function FoodExpenseForm({
  today,
  foodCategories,
  paymentMethods,
  defaultCategoryId,
  groceriesCategoryId,
  expense = null,
  onSuccess,
  onCancel,
}: FoodExpenseFormProps) {
  const isEditing = Boolean(expense);
  const [formError, setFormError] = useState<string | null>(null);
  const [categoryManuallyPicked, setCategoryManuallyPicked] = useState(isEditing);
  const submitLockRef = useRef(false);

  const defaultPaymentMethodId =
    paymentMethods.find((p) => p.isDefault)?.id ?? paymentMethods[0]?.id ?? "";

  const defaultValues: FoodExpenseFormValues = expense
    ? {
        amount: expense.amount,
        categoryId: expense.categoryId || defaultCategoryId,
        foodCategory: expense.foodCategory,
        mealType: expense.mealType,
        foodType: expense.foodType,
        transactionDate: expense.transactionDate,
        transactionTime: expense.transactionTime,
        restaurantName: expense.restaurantName,
        foodItem: expense.foodItem,
        quantity: expense.quantity,
        paymentMethodId: expense.paymentMethodId || defaultPaymentMethodId,
        spendingType: expense.spendingType === "want" ? "want" : "need",
        description: expense.description,
        notes: expense.notes,
      }
    : {
        amount: "",
        categoryId: defaultCategoryId,
        foodCategory: "lunch",
        mealType: "lunch",
        foodType: "",
        transactionDate: today,
        transactionTime: "",
        restaurantName: "",
        foodItem: "",
        quantity: "",
        paymentMethodId: defaultPaymentMethodId,
        spendingType: "need",
        description: "",
        notes: "",
      };

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FoodExpenseFormValues>({
    resolver: zodResolver(foodExpenseFormSchema),
    defaultValues,
    mode: "onTouched",
  });

  const selectedFoodCategory = useWatch({
    control,
    name: "foodCategory",
    defaultValue: defaultValues.foodCategory,
  });
  const selectedSpendingType = useWatch({
    control,
    name: "spendingType",
    defaultValue: defaultValues.spendingType,
  });
  const descriptionValue = useWatch({
    control,
    name: "description",
    defaultValue: defaultValues.description,
  });
  const notesValue = useWatch({
    control,
    name: "notes",
    defaultValue: defaultValues.notes,
  });

  useEffect(() => {
    if (categoryManuallyPicked) {
      return;
    }
    if (selectedFoodCategory === "groceries" && groceriesCategoryId) {
      setValue("categoryId", groceriesCategoryId, { shouldValidate: false });
    } else if (defaultCategoryId) {
      setValue("categoryId", defaultCategoryId, { shouldValidate: false });
    }
  }, [
    categoryManuallyPicked,
    selectedFoodCategory,
    groceriesCategoryId,
    defaultCategoryId,
    setValue,
  ]);

  const submitFoodExpense = async (values: FoodExpenseFormValues) => {
    if (submitLockRef.current) {
      return;
    }

    submitLockRef.current = true;
    setFormError(null);

    try {
      const result = expense
        ? await updateFoodExpenseAction({ id: expense.id, ...values })
        : await createFoodExpenseAction(values);

      if (!result.ok) {
        if (result.fieldErrors) {
          for (const [field, message] of Object.entries(result.fieldErrors)) {
            if (message) {
              setError(field as FoodExpenseFormField, {
                type: "server",
                message,
              });
            }
          }
        }
        setFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(
        expense ? "Food expense updated." : "Food expense added.",
      );
      onSuccess();
    } catch {
      setFormError(SAVE_FALLBACK_ERROR);
      toast.error(SAVE_FALLBACK_ERROR);
    } finally {
      submitLockRef.current = false;
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    void handleSubmit(submitFoodExpense)(event);
  };

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
      {formError ? <Alert variant="error">{formError}</Alert> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          htmlFor="food-amount"
          label="Amount (₹)"
          error={errors.amount?.message}
        >
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-muted-foreground">
              ₹
            </span>
            <Input
              id="food-amount"
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              className="pl-8 tabular-nums"
              invalid={Boolean(errors.amount)}
              aria-describedby={getFieldDescriptionIds({
                id: "food-amount",
                error: errors.amount?.message,
              })}
              {...register("amount")}
            />
          </div>
        </Field>

        <Field
          htmlFor="food-date"
          label="Date"
          error={errors.transactionDate?.message}
        >
          <Input
            id="food-date"
            type="date"
            invalid={Boolean(errors.transactionDate)}
            aria-describedby={getFieldDescriptionIds({
              id: "food-date",
              error: errors.transactionDate?.message,
            })}
            {...register("transactionDate")}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          htmlFor="food-category"
          label="Food category"
          error={errors.foodCategory?.message}
        >
          <Select
            id="food-category"
            invalid={Boolean(errors.foodCategory)}
            aria-describedby={getFieldDescriptionIds({
              id: "food-category",
              error: errors.foodCategory?.message,
            })}
            {...register("foodCategory")}
          >
            {FOOD_CATEGORY_VALUES.map((cat) => (
              <option key={cat} value={cat}>
                {FOOD_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          htmlFor="food-meal-type"
          label="Meal type"
          error={errors.mealType?.message}
        >
          <Select
            id="food-meal-type"
            invalid={Boolean(errors.mealType)}
            aria-describedby={getFieldDescriptionIds({
              id: "food-meal-type",
              error: errors.mealType?.message,
            })}
            {...register("mealType")}
          >
            {MEAL_TYPE_VALUES.map((meal) => (
              <option key={meal} value={meal}>
                {MEAL_TYPE_LABELS[meal]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          htmlFor="food-restaurant"
          label="Restaurant / Vendor (optional)"
          error={errors.restaurantName?.message}
        >
          <Input
            id="food-restaurant"
            type="text"
            maxLength={120}
            placeholder="e.g., Swiggy, Sagar Ratna, BigBasket"
            invalid={Boolean(errors.restaurantName)}
            {...register("restaurantName")}
          />
        </Field>

        <Field
          htmlFor="food-payment-method"
          label="Payment method"
          error={errors.paymentMethodId?.message}
        >
          <Select
            id="food-payment-method"
            invalid={Boolean(errors.paymentMethodId)}
            aria-describedby={getFieldDescriptionIds({
              id: "food-payment-method",
              error: errors.paymentMethodId?.message,
            })}
            {...register("paymentMethodId")}
          >
            <option value="">Select payment method</option>
            {paymentMethods.map((method) => (
              <option key={method.id} value={method.id}>
                {method.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          htmlFor="food-time"
          label="Time (optional)"
          error={errors.transactionTime?.message}
        >
          <Input
            id="food-time"
            type="time"
            invalid={Boolean(errors.transactionTime)}
            {...register("transactionTime")}
          />
        </Field>

        <Field
          htmlFor="food-account-category"
          label="Budget category"
          hint="Links to existing Food or Groceries budget limits"
          error={errors.categoryId?.message}
        >
          <Select
            id="food-account-category"
            invalid={Boolean(errors.categoryId)}
            {...register("categoryId", {
              onChange: () => {
                setCategoryManuallyPicked(true);
              },
            })}
          >
            {foodCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field
          htmlFor="food-item"
          label="Item / dish (optional)"
          error={errors.foodItem?.message}
        >
          <Input
            id="food-item"
            type="text"
            maxLength={160}
            placeholder="e.g., Masala Dosa"
            invalid={Boolean(errors.foodItem)}
            {...register("foodItem")}
          />
        </Field>

        <Field
          htmlFor="food-type"
          label="Source (optional)"
          error={errors.foodType?.message}
        >
          <Select
            id="food-type"
            invalid={Boolean(errors.foodType)}
            {...register("foodType")}
          >
            <option value="">Not specified</option>
            {FOOD_TYPE_VALUES.map((ft) => (
              <option key={ft} value={ft}>
                {FOOD_TYPE_LABELS[ft]}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          htmlFor="food-quantity"
          label="Qty (optional)"
          error={errors.quantity?.message}
        >
          <Input
            id="food-quantity"
            type="text"
            inputMode="decimal"
            placeholder="e.g., 1"
            className="tabular-nums"
            invalid={Boolean(errors.quantity)}
            {...register("quantity")}
          />
        </Field>
      </div>

      <Field
        htmlFor="food-spending-type"
        label="Spending classification"
        error={errors.spendingType?.message}
      >
        <div
          id="food-spending-type"
          role="radiogroup"
          aria-label="Spending classification"
          className="grid grid-cols-2 gap-2"
        >
          {(
            [
              {
                value: "need",
                label: "Needs",
                hint: "Essential meals or groceries",
              },
              {
                value: "want",
                label: "Wants",
                hint: "Treats, dining out, or cravings",
              },
            ] as const
          ).map((option) => {
            const selected = selectedSpendingType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() =>
                  setValue("spendingType", option.value, {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30",
                  selected
                    ? "border-accent bg-accent-soft text-accent-strong"
                    : "border-border bg-surface text-foreground hover:bg-surface-muted",
                )}
              >
                <span className="block text-sm font-medium">{option.label}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">
                  {option.hint}
                </span>
              </button>
            );
          })}
        </div>
      </Field>

      <Field
        htmlFor="food-description"
        label="Description (optional)"
        hint={`${descriptionValue?.length ?? 0}/500`}
        error={errors.description?.message}
      >
        <Input
          id="food-description"
          type="text"
          maxLength={500}
          placeholder="Short summary for ledger history"
          invalid={Boolean(errors.description)}
          {...register("description")}
        />
      </Field>

      <Field
        htmlFor="food-notes"
        label="Notes (optional)"
        hint={`${notesValue?.length ?? 0}/1000`}
        error={errors.notes?.message}
      >
        <Textarea
          id="food-notes"
          rows={2}
          maxLength={1000}
          placeholder="Extra context, offers applied, or meal notes"
          invalid={Boolean(errors.notes)}
          {...register("notes")}
        />
      </Field>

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
              Saving…
            </>
          ) : expense ? (
            "Save changes"
          ) : (
            "Add food expense"
          )}
        </Button>
      </div>
    </form>
  );
}
