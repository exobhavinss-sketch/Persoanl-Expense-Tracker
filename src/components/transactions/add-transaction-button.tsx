"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type {
  CategoryOption,
  PaymentMethodOption,
  TransactionType,
} from "@/lib/transactions/types";
import { TransactionForm } from "./transaction-form";

type AddTransactionButtonProps = {
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
  defaultType?: TransactionType;
  label?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  className?: string;
};

export function AddTransactionButton({
  categories,
  paymentMethods,
  defaultType = "expense",
  label = "Add transaction",
  size = "md",
  variant = "primary",
  className,
}: AddTransactionButtonProps) {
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
        title="Add transaction"
        description="Record income or an expense. Amounts are stored and shown in Indian Rupees (INR)."
        size="lg"
      >
        <TransactionForm
          categories={categories}
          paymentMethods={paymentMethods}
          defaultType={defaultType}
          onSuccess={handleSuccess}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
