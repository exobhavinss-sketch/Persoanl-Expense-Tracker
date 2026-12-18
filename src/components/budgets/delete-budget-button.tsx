"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteBudgetAction } from "@/app/actions/budgets";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  BUDGET_PERIOD_LABELS,
  formatBudgetDateRange,
  getBudgetDisplayName,
} from "@/lib/budgets/format";
import type { BudgetItem } from "@/lib/budgets/types";
import { formatINRFromCents } from "@/lib/transactions/format";
import { BudgetMetaBadge } from "./budget-presentation";

type DeleteBudgetButtonProps = {
  budget: BudgetItem;
};

const DELETE_FALLBACK_ERROR =
  "We couldn't delete this budget right now. Please try again.";

export function DeleteBudgetButton({ budget }: DeleteBudgetButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const displayName = getBudgetDisplayName(budget);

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
      const result = await deleteBudgetAction({
        id: budget.id,
      });

      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success("Budget deleted.");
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
        aria-label={`Delete ${displayName}`}
        title="Delete budget"
        onClick={handleOpen}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={closeDialog}
        title="Delete budget?"
        description="This removes the budget target only. Your transactions and spending history are never deleted. This action cannot be undone."
      >
        <div className="rounded-xl border border-border bg-surface-muted/60 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium break-words text-foreground">
                {displayName}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <BudgetMetaBadge tone="accent">
                  {BUDGET_PERIOD_LABELS[budget.period]}
                </BudgetMetaBadge>
                <BudgetMetaBadge>
                  {budget.categoryId ? "Category" : "Overall"}
                </BudgetMetaBadge>
                <span className="text-xs text-muted-foreground">
                  {formatBudgetDateRange(budget.startDate, budget.endDate)}
                </span>
              </div>
            </div>
            <p className="shrink-0 text-sm font-semibold tracking-[-0.01em] text-foreground tabular-nums">
              {formatINRFromCents(budget.allocatedCents)}
            </p>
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
                Delete budget
              </>
            )}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
