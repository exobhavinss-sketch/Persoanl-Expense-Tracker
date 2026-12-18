"use client";

import { motion } from "framer-motion";
import { Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OcrStage } from "@/lib/receipts/ocr/types";
import { getStageDisplayLabel } from "./scanner-helpers";

type ReceiptOcrProgressProps = {
  stage: OcrStage | "extracting";
  progress: number;
  message: string;
  onCancel: () => void;
};

export function ReceiptOcrProgress({
  stage,
  progress,
  message,
  onCancel,
}: ReceiptOcrProgressProps) {
  const safePercent = Math.min(
    100,
    Math.max(0, Math.round((Number.isFinite(progress) ? progress : 0) * 100)),
  );
  const stageLabel = getStageDisplayLabel(stage);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16 }}
      role="status"
      aria-live="polite"
      className="rounded-xl border border-accent/25 bg-accent-soft/45 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Loader2
            className="size-4 animate-spin text-accent-strong"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-foreground">
            {stageLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-accent-strong tabular-nums">
            {safePercent}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-danger"
          >
            <XCircle className="size-3.5" aria-hidden="true" />
            Cancel
          </Button>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface ring-1 ring-border"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-200"
          style={{ width: `${safePercent}%` }}
        />
      </div>

      <p className="mt-2 text-xs text-muted-foreground">{message}</p>
    </motion.div>
  );
}
