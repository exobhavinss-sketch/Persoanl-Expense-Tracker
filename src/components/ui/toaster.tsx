"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      closeButton
      toastOptions={{
        className: "font-sans",
        classNames: {
          toast:
            "rounded-xl border border-border bg-surface text-foreground shadow-[0_12px_32px_rgba(12,21,18,0.14)]",
          description: "text-muted-foreground",
          success: "border-accent/25",
          error: "border-danger/25",
          actionButton: "bg-accent text-white",
          cancelButton: "bg-surface-muted text-foreground",
          closeButton: "border-border bg-surface text-muted-foreground",
        },
      }}
    />
  );
}
