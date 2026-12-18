"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteTransactionAction } from "@/app/actions/transactions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatTransactionDate } from "@/lib/transactions/format";
import {
  getTransactionTitle,
  type TransactionItem,
} from "@/lib/transactions/types";
import {
  SpendingBadge,
  TransactionAmount,
  TypeBadge,
} from "./transaction-presentation";

type DeleteTransactionButtonProps = {
  transaction: TransactionItem;
};

const DELETE_FALLBACK_ERROR =
  "We couldn't delete this transaction right now. Please try again.";

export function DeleteTransactionButton({
  transaction,
}: DeleteTransactionButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const title = getTransactionTitle(transaction);

  const closeDialog = () => {
    if (deletingRef.current) {
      return;
    }

    setOpen(false);
    setError(null);
  };

  const handleOpen = () => {
    setError(null);
    setOpen(true);
  };

  const handleDelete = async () => {
    if (deletingRef.current) {
      return;
    }

    deletingRef.current = true;
    setIsDeleting(true);
    setError(null);

    try {
      const result = await deleteTransactionAction({
        id: transaction.id,
      });

      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success("Transaction deleted.");
      setOpen(false);
      router.refresh();
    } catch {
      setError(DELETE_FALLBACK_ERROR);
      toast.error(DELETE_FALLBACK_ERROR);
    } finally {
      deletingRef.current = false;
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="size-9 px-0 text-muted-foreground hover:bg-danger-soft hover:text-danger"
        aria-label={`Delete ${title}`}
        title="Delete transaction"
        onClick={handleOpen}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={closeDialog}
        title="Delete transaction?"
        description="This permanently removes the transaction from your ledger. This action cannot be undone."
      >
        <div className="rounded-xl border border-border bg-surface-muted/60 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium break-words text-foreground">
                {title}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <TypeBadge type={transaction.type} />
                {transaction.type === "expense" ? (
                  <SpendingBadge spendingType={transaction.spendingType} />
                ) : null}
                <span className="text-xs text-muted-foreground">
                  {transaction.categoryName} ·{" "}
                  {formatTransactionDate(transaction.date)}
                </span>
              </div>
            </div>
            <TransactionAmount
              type={transaction.type}
              amountCents={transaction.amountCents}
              className="text-sm"
            />
          </div>
        </div>

        {error ? (
          <div className="mt-4">
            <Alert variant="error">{error}</Alert>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={closeDialog}
            disabled={isDeleting}
            data-autofocus
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleDelete}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Deleting…
              </>
            ) : (
              <>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete transaction
              </>
            )}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
