"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { BudgetCategoryOption } from "@/lib/budgets/types";
import { BudgetForm } from "./budget-form";

type AddBudgetButtonProps = {
  categories: BudgetCategoryOption[];
  today: string;
  label?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  className?: string;
};

export function AddBudgetButton({
  categories,
  today,
  label = "Add budget",
  size = "md",
  variant = "primary",
  className,
}: AddBudgetButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const handleSuccess = () => {
    setOpen(false);
    router.refresh();
  };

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
        title="Add budget"
        description="Set a weekly or monthly spending limit for all expenses or one expense category. Budgets track expenses only."
        size="lg"
      >
        <BudgetForm
          categories={categories}
          today={today}
          onSuccess={handleSuccess}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
