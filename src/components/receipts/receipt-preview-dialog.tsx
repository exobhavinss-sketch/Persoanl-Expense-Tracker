"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { getReceiptPreviewUrlAction } from "@/app/actions/receipt-persistence";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type ReceiptPreviewDialogProps = {
  open: boolean;
  receiptId: string | null;
  filename?: string;
  onClose: () => void;
};

export function ReceiptPreviewDialog({
  open,
  receiptId,
  filename = "Receipt preview",
  onClose,
}: ReceiptPreviewDialogProps) {
  const [loading, setLoading] = useState(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [expiresInSeconds, setExpiresInSeconds] = useState<number>(60);
  const [error, setError] = useState<string | null>(null);

  const loadSignedPreview = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    setSignedUrl(null);

    try {
      const res = await getReceiptPreviewUrlAction(id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSignedUrl(res.signedUrl);
      setExpiresInSeconds(res.expiresInSeconds);
    } catch {
      setError("Could not load private signed preview. Please retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && receiptId) {
      const timer = window.setTimeout(() => {
        void loadSignedPreview(receiptId);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, receiptId, loadSignedPreview]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={filename}
      description="Temporary signed preview loaded directly from private Storage (never cached permanently)."
      size="lg"
    >
      <div className="space-y-4">
        {loading ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface-muted/40 p-6 text-xs text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-accent-strong" />
            <span>Requesting short-lived private signed preview…</span>
          </div>
        ) : error ? (
          <Alert variant="error">
            <div className="space-y-2.5">
              <p>{error}</p>
              {receiptId ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadSignedPreview(receiptId)}
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Refresh signed preview
                </Button>
              ) : null}
            </div>
          </Alert>
        ) : signedUrl ? (
          <div className="overflow-hidden rounded-xl border border-border bg-surface-muted/40 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={signedUrl}
              alt={filename}
              className="mx-auto max-h-[65dvh] w-full rounded-lg object-contain"
              onError={() => {
                setSignedUrl(null);
                setError(
                  "The temporary signed preview URL expired or failed to load. Request a fresh preview link.",
                );
              }}
            />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-accent-strong" aria-hidden="true" />
            Private bucket · signed URL expires after {expiresInSeconds}s
          </span>
          {receiptId ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={() => void loadSignedPreview(receiptId)}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Refresh preview
            </Button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
