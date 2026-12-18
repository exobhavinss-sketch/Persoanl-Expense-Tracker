"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  getTransactionTitle,
  type CategoryOption,
  type PaymentMethodOption,
  type TransactionEditable,
  type TransactionItem,
} from "@/lib/transactions/types";
import { TransactionForm } from "./transaction-form";

type EditTransactionButtonProps = {
  transaction: TransactionItem;
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
};

export function EditTransactionButton({
  transaction,
  categories,
  paymentMethods,
}: EditTransactionButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const title = getTransactionTitle(transaction);

  const editable: TransactionEditable = {
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount,
    title: transaction.merchantName ?? "",
    categoryId: transaction.categoryId ?? "",
    paymentMethodId: transaction.paymentMethodId ?? "",
    spendingType:
      transaction.type === "expense" &&
      (transaction.spendingType === "need" ||
        transaction.spendingType === "want")
        ? transaction.spendingType
        : "",
    description: transaction.description ?? "",
    date: transaction.date,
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
        aria-label={`Edit ${title}`}
        title="Edit transaction"
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Edit transaction"
        description="Update the details of this transaction. Changes are re-validated on the server before saving."
        size="lg"
      >
        <TransactionForm
          categories={categories}
          paymentMethods={paymentMethods}
          defaultType={transaction.type}
          transaction={editable}
          onSuccess={handleSuccess}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
