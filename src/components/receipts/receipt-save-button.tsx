"use client";

import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";

type ReceiptSaveButtonProps = {
  isSaving: boolean;
  disabled: boolean;
  onClick: () => void;
};

export function ReceiptSaveButton({
  isSaving,
  disabled,
  onClick,
}: ReceiptSaveButtonProps) {
  return (
    <Button
      type="button"
      variant="primary"
      disabled={disabled || isSaving}
      className="w-full sm:w-auto"
      onClick={onClick}
    >
      {isSaving ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Saving transaction…
        </>
      ) : (
        <>
          <Save className="size-4" aria-hidden="true" />
          Save Transaction
        </>
      )}
    </Button>
  );
}
