"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { deleteReceiptAction } from "@/app/actions/receipt-persistence";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type ReceiptDeleteDialogProps = {
  open: boolean;
  receiptId: string | null;
  filename?: string;
  linkedToTransaction: boolean;
  onClose: () => void;
  onDeleted: (receiptId: string) => void;
};

export function ReceiptDeleteDialog({
  open,
  receiptId,
  filename = "this receipt",
  linkedToTransaction,
  onClose,
  onDeleted,
}: ReceiptDeleteDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    if (!receiptId || deleting) {
      return;
    }

    setDeleting(true);
    setError(null);

    try {
      const res = await deleteReceiptAction(receiptId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onDeleted(res.receiptId);
      onClose();
    } catch {
      setError("Could not delete this receipt right now. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!deleting) {
          setError(null);
          onClose();
        }
      }}
      title="Delete receipt image"
      description="Remove the uploaded image from private storage and delete its receipt metadata record."
      size="md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              Confirm permanent receipt removal for {filename}
            </p>
            <p className="leading-5 text-muted-foreground">
              {linkedToTransaction
                ? "Deleting this receipt permanently removes the stored file and receipt metadata, while your linked transaction record stays intact in your ledger."
                : "Deleting this receipt permanently removes the stored file and receipt metadata."}
            </p>
          </div>
        </div>

        {error ? <Alert variant="error">{error}</Alert> : null}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={deleting}
            onClick={() => {
              setError(null);
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={deleting}
            onClick={() => void handleConfirmDelete()}
          >
            {deleting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Deleting…
              </>
            ) : (
              <>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete receipt
              </>
            )}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
