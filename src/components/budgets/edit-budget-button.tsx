"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getBudgetDisplayName } from "@/lib/budgets/format";
import type {
  BudgetCategoryOption,
  BudgetEditable,
  BudgetItem,
} from "@/lib/budgets/types";
import { BudgetForm } from "./budget-form";

type EditBudgetButtonProps = {
  budget: BudgetItem;
  categories: BudgetCategoryOption[];
  today: string;
};

export function EditBudgetButton({
  budget,
  categories,
  today,
}: EditBudgetButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const displayName = getBudgetDisplayName(budget);

  const editable: BudgetEditable = {
    id: budget.id,
    categoryId: budget.categoryId ?? "",
    budgetAmount: budget.allocatedInput,
    period: budget.period,
    startDate: budget.startDate,
    endDate: budget.endDate,
  };

  const handleSuccess = () => {
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="size-9 px-0"
        aria-label={`Edit ${displayName}`}
        title="Edit budget"
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Edit budget"
        description="Update the amount, scope, period, or dates. Changes are re-validated on the server before saving."
        size="lg"
      >
        <BudgetForm
          categories={categories}
          today={today}
          budget={editable}
          onSuccess={handleSuccess}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
