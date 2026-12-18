"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  Camera,
  ImageUp,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { MAX_RECEIPT_FILE_SIZE_BYTES } from "@/lib/receipts/ocr/types";
import { cn } from "@/lib/utils/cn";
import { formatFileSizeLabel } from "./scanner-helpers";

type ImageDimensions = Readonly<{
  width: number;
  height: number;
}>;

type ReceiptUploadProps = {
  selectedFile: File | null;
  previewUrl: string | null;
  dimensions: ImageDimensions | null;
  validationError: string | null;
  disabled?: boolean;
  onFileSelect: (file: File) => void;
  onFileRemove: () => void;
  onDimensionsLoaded: (dims: ImageDimensions) => void;
};

const ACCEPT_ATTR = "image/jpeg,image/png,image/webp";
const MAX_MB = Math.round(MAX_RECEIPT_FILE_SIZE_BYTES / (1024 * 1024));

export function ReceiptUpload({
  selectedFile,
  previewUrl,
  dimensions,
  validationError,
  disabled = false,
  onFileSelect,
  onFileRemove,
  onDimensionsLoaded,
}: ReceiptUploadProps) {
  const browseInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      onFileSelect(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) {
      return;
    }
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileSelect(file);
    }
  };

  return (
    <section
      aria-label="Receipt upload and preview"
      className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
            Receipt image
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Processed strictly on your device. PNG, JPG, JPEG, or WebP up to {MAX_MB} MB.
          </p>
        </div>
      </div>

      <input
        ref={browseInputRef}
        type="file"
        accept={ACCEPT_ATTR}
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only"
        aria-label="Upload receipt image"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept={ACCEPT_ATTR}
        capture="environment"
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only"
        aria-label="Capture receipt photo with camera"
      />

      {validationError ? (
        <Alert variant="error" className="mt-4">
          {validationError}
        </Alert>
      ) : null}

      {!selectedFile || !previewUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "mt-4 flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors",
            isDragging
              ? "border-accent bg-accent-soft/50"
              : "border-border bg-surface-muted/40 hover:border-[#c5d2ca]",
            disabled && "pointer-events-none opacity-60",
          )}
        >
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface text-accent-strong shadow-xs ring-1 ring-border">
            <ImageUp className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-semibold text-foreground">
            Drop a receipt screenshot or photo here
          </p>
          <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
            Supports Google Pay, PhonePe, Paytm, bank transfers, and printed Indian bills.
          </p>

          <div className="mt-5 flex w-full max-w-xs flex-col gap-2 sm:max-w-none sm:flex-row sm:justify-center">
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={disabled}
              onClick={() => browseInputRef.current?.click()}
            >
              <Upload className="size-4" aria-hidden="true" />
              Choose image
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={disabled}
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera className="size-4" aria-hidden="true" />
              Take photo
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="overflow-hidden rounded-xl border border-border bg-surface-muted/50 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={`Preview of ${selectedFile.name}`}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  onDimensionsLoaded({
                    width: img.naturalWidth,
                    height: img.naturalHeight,
                  });
                }
              }}
              className="mx-auto max-h-[380px] w-full rounded-lg object-contain"
            />
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-muted/35 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground">
                {selectedFile.name}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                {formatFileSizeLabel(selectedFile.size)}
                {dimensions
                  ? ` · ${dimensions.width} × ${dimensions.height} px`
                  : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => browseInputRef.current?.click()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Replace
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => cameraInputRef.current?.click()}
                className="sm:hidden"
              >
                <Camera className="size-3.5" aria-hidden="true" />
                Retake
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={disabled}
                onClick={onFileRemove}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
