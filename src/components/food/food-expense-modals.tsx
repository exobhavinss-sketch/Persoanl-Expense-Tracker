"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteFoodExpenseAction } from "@/app/actions/food";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type {
  FoodCategoryRecord,
  FoodExpenseEditable,
  FoodExpenseItem,
} from "@/lib/food/types";
import { normalizeTimeForInput } from "@/lib/food/validation";
import {
  formatINRFromCents,
  formatTransactionDate,
} from "@/lib/transactions/format";
import type { PaymentMethodOption } from "@/lib/transactions/types";
import { FoodExpenseForm } from "./food-expense-form";

function toEditable(
  item: FoodExpenseItem,
  defaultCategoryId: string,
): FoodExpenseEditable {
  const defaultFoodCategory =
    item.foodCategory ??
    (item.categoryName.trim().toLowerCase() === "groceries"
      ? "groceries"
      : "other");

  return {
    id: item.id,
    amount: item.amount,
    categoryId: item.categoryId ?? defaultCategoryId,
    paymentMethodId: item.paymentMethodId ?? "",
    spendingType: item.spendingType === "want" ? "want" : "need",
    transactionDate: item.date,
    transactionTime: normalizeTimeForInput(item.time),
    restaurantName: item.restaurantName ?? item.merchantName ?? "",
    foodCategory: defaultFoodCategory,
    mealType: item.mealType ?? "other",
    foodType: item.foodType ?? "",
    foodItem: item.foodItem ?? "",
    quantity: item.quantity ?? "",
    description: item.description ?? "",
    notes: item.foodNotes ?? item.txNotes ?? "",
  };
}

export function AddFoodExpenseButton({
  today,
  foodCategories,
  paymentMethods,
  defaultCategoryId,
  groceriesCategoryId,
  label = "Add food expense",
  size = "md",
  variant = "primary",
  className,
}: {
  today: string;
  foodCategories: FoodCategoryRecord[];
  paymentMethods: PaymentMethodOption[];
  defaultCategoryId: string;
  groceriesCategoryId: string | null;
  label?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        className={className}
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" aria-hidden="true" />
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add food expense"
        description="Recorded as a verified expense transaction with linked meal and category metadata."
        size="lg"
      >
        <FoodExpenseForm
          today={today}
          foodCategories={foodCategories}
          paymentMethods={paymentMethods}
          defaultCategoryId={defaultCategoryId}
          groceriesCategoryId={groceriesCategoryId}
          onSuccess={() => {
            setOpen(false);
            router.refresh();
          }}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}

export function EditFoodExpenseButton({
  item,
  today,
  foodCategories,
  paymentMethods,
  defaultCategoryId,
  groceriesCategoryId,
}: {
  item: FoodExpenseItem;
  today: string;
  foodCategories: FoodCategoryRecord[];
  paymentMethods: PaymentMethodOption[];
  defaultCategoryId: string;
  groceriesCategoryId: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const title = item.restaurantName || item.merchantName || item.foodCategoryLabel;

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Edit food expense ${title}`}
        onClick={() => setOpen(true)}
        className="size-8 px-0 text-muted-foreground hover:text-foreground"
      >
        <Pencil className="size-3.5" aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={item.hasFoodDetails ? "Edit food expense" : "Add food details"}
        description="Updates both the main transaction and its linked food metadata atomically."
        size="lg"
      >
        <FoodExpenseForm
          today={today}
          foodCategories={foodCategories}
          paymentMethods={paymentMethods}
          defaultCategoryId={defaultCategoryId}
          groceriesCategoryId={groceriesCategoryId}
          expense={toEditable(item, defaultCategoryId)}
          onSuccess={() => {
            setOpen(false);
            router.refresh();
          }}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}

export function DeleteFoodExpenseButton({
  item,
}: {
  item: FoodExpenseItem;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const title = item.restaurantName || item.merchantName || item.foodCategoryLabel;

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteFoodExpenseAction({ id: item.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Food expense deleted.");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("We couldn't delete this food expense right now.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Delete food expense ${title}`}
        onClick={() => setOpen(true)}
        className="size-8 px-0 text-muted-foreground hover:bg-danger-soft hover:text-danger"
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete food expense"
        description="This removes the expense from your main ledger, budgets, analytics, and linked food details."
        size="md"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-surface-muted/50 px-3.5 py-3 text-sm">
            <p className="font-medium text-foreground">{title}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatTransactionDate(item.date)} ·{" "}
              <span className="font-medium text-foreground tabular-nums">
                {formatINRFromCents(item.amountCents)}
              </span>
            </p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void handleDelete()}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Deleting…
                </>
              ) : (
                "Delete expense"
              )}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
