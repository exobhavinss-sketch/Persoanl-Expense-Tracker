"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { RotateCcw, ScanLine, Shield } from "lucide-react";
import { toast } from "sonner";
import { checkReceiptDuplicatesAction } from "@/app/actions/receipt-duplicates";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { buildDuplicateErrorResult } from "@/lib/receipts/duplicate-detection/matching";
import type { DuplicateDetectionResult } from "@/lib/receipts/duplicate-detection/types";
import { runReceiptOcr, validateReceiptImageFile } from "@/lib/receipts/ocr";
import type { OcrProgress } from "@/lib/receipts/ocr/types";
import { parseReceiptText } from "@/lib/receipts/parser";
import {
  buildInitialReviewValues,
  createInitialEditedFieldsMap,
  type EditedFieldsMap,
} from "@/lib/receipts/review-helpers";
import type {
  ReceiptReviewValues,
  ValidatedReceiptReview,
} from "@/lib/receipts/review-schema";
import type { ParsedReceipt } from "@/lib/receipts/types";
import type {
  CategoryOption,
  PaymentMethodOption,
} from "@/lib/transactions/types";
import { ReceiptFinalReview } from "./receipt-final-review";
import { ReceiptOcrProgress } from "./receipt-ocr-progress";
import { ReceiptReviewForm } from "./receipt-review-form";
import { ReceiptUpload } from "./receipt-upload";

type ScanStatus = "idle" | "processing" | "completed" | "error" | "cancelled";
type ReviewStep = "scanner" | "edit" | "final" | "confirmed";

type ReviewDraft = {
  sessionId: number;
  rawValues: ReceiptReviewValues;
  validatedValues: ValidatedReceiptReview | null;
  editedFields: EditedFieldsMap;
};

type DuplicateCheckState = {
  isChecking: boolean;
  result: DuplicateDetectionResult | null;
  acknowledged: boolean;
};

const INITIAL_DUPLICATE_STATE: DuplicateCheckState = {
  isChecking: false,
  result: null,
  acknowledged: false,
};

type ReceiptScannerViewProps = {
  categories?: CategoryOption[];
  paymentMethods?: PaymentMethodOption[];
  referenceLoadError?: string | null;
};

export function ReceiptScannerView({
  categories = [],
  paymentMethods = [],
  referenceLoadError = null,
}: ReceiptScannerViewProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [scanStatus, setScanStatus] = useState<ScanStatus>("idle");
  const [progressStage, setProgressStage] = useState<
    OcrProgress["stage"] | "extracting"
  >("validating");
  const [progressValue, setProgressValue] = useState<number>(0);
  const [progressMessage, setProgressMessage] = useState<string>(
    "Ready to extract receipt details.",
  );
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [emptyOcrNotice, setEmptyOcrNotice] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<{
    parsed: ParsedReceipt;
    ocrConfidence: number;
    durationMs: number;
  } | null>(null);

  const [reviewStep, setReviewStep] = useState<ReviewStep>("scanner");
  const [reviewDraft, setReviewDraft] = useState<ReviewDraft | null>(null);
  const [duplicateState, setDuplicateState] = useState<DuplicateCheckState>(
    INITIAL_DUPLICATE_STATE,
  );

  const abortControllerRef = useRef<AbortController | null>(null);
  const processingLockRef = useRef(false);
  const sessionCounterRef = useRef(0);
  const duplicateRequestSeqRef = useRef(0);
  const duplicateLockRef = useRef(false);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      duplicateRequestSeqRef.current += 1;
    };
  }, []);

  const invalidateDuplicateState = () => {
    duplicateRequestSeqRef.current += 1;
    duplicateLockRef.current = false;
    setDuplicateState(INITIAL_DUPLICATE_STATE);
  };

  const resetExtractionState = () => {
    setScanStatus("idle");
    setProgressStage("validating");
    setProgressValue(0);
    setProgressMessage("Ready to extract receipt details.");
    setOcrError(null);
    setEmptyOcrNotice(null);
    setParsedResult(null);
    setReviewStep("scanner");
    setReviewDraft(null);
    invalidateDuplicateState();
  };

  const runDuplicateCheck = async (validated: ValidatedReceiptReview) => {
    if (duplicateLockRef.current) {
      return;
    }

    duplicateLockRef.current = true;
    duplicateRequestSeqRef.current += 1;
    const requestId = duplicateRequestSeqRef.current;

    setDuplicateState({
      isChecking: true,
      result: null,
      acknowledged: false,
    });

    try {
      const res = await checkReceiptDuplicatesAction({
        merchantName: validated.merchantName || null,
        amountPaise: validated.amountPaise,
        transactionDate: validated.transactionDate,
        transactionReference: validated.transactionReference || null,
        transactionType: validated.transactionType,
      });

      if (requestId !== duplicateRequestSeqRef.current) {
        return;
      }

      setDuplicateState({
        isChecking: false,
        result: res,
        acknowledged: false,
      });
    } catch {
      if (requestId !== duplicateRequestSeqRef.current) {
        return;
      }

      setDuplicateState({
        isChecking: false,
        result: buildDuplicateErrorResult(
          "Duplicate checking could not be completed. Please retry.",
        ),
        acknowledged: false,
      });
    } finally {
      if (requestId === duplicateRequestSeqRef.current) {
        duplicateLockRef.current = false;
      }
    }
  };

  const handleFileSelect = (file: File) => {
    if (processingLockRef.current) {
      return;
    }

    const validation = validateReceiptImageFile(file);
    if (!validation.ok) {
      setValidationError(validation.error.message);
      return;
    }

    setValidationError(null);
    resetExtractionState();
    setDimensions(null);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleFileRemove = () => {
    if (processingLockRef.current) {
      return;
    }
    setValidationError(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    setDimensions(null);
    resetExtractionState();
  };

  const handleCancelOcr = () => {
    abortControllerRef.current?.abort();
  };

  const handleRunOcr = async () => {
    if (!selectedFile || processingLockRef.current) {
      return;
    }

    processingLockRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setOcrError(null);
    setEmptyOcrNotice(null);
    setParsedResult(null);
    setReviewStep("scanner");
    setReviewDraft(null);
    invalidateDuplicateState();
    setScanStatus("processing");
    setProgressStage("validating");
    setProgressValue(0.05);
    setProgressMessage("Validating receipt image…");

    try {
      const result = await runReceiptOcr(selectedFile, {
        signal: controller.signal,
        onProgress: (update) => {
          setProgressStage(update.stage);
          setProgressValue(update.progress);
          setProgressMessage(update.message);
        },
      });

      if (!result.ok) {
        if (result.error.code === "CANCELLED") {
          setScanStatus("cancelled");
          return;
        }
        setScanStatus("error");
        setOcrError(result.error.message);
        return;
      }

      if (!result.text.trim()) {
        setScanStatus("completed");
        setEmptyOcrNotice(
          "No readable text was detected in this image. Try a sharper, well-lit photo or remove shadows.",
        );
        return;
      }

      setProgressStage("extracting");
      setProgressValue(0.95);
      setProgressMessage("Extracting transaction details…");

      let parsed: ParsedReceipt;
      try {
        parsed = parseReceiptText(result.text);
      } catch {
        setScanStatus("error");
        setOcrError(
          "We could not structure the detected receipt text. Try retrying or choose another image.",
        );
        return;
      }

      sessionCounterRef.current += 1;
      const nextSessionId = sessionCounterRef.current;

      setProgressStage("completed");
      setProgressValue(1);
      setProgressMessage("Processing complete.");
      setScanStatus("completed");
      setParsedResult({
        parsed,
        ocrConfidence: result.confidence,
        durationMs: result.durationMs,
      });
      setReviewDraft({
        sessionId: nextSessionId,
        rawValues: buildInitialReviewValues(parsed, paymentMethods),
        validatedValues: null,
        editedFields: createInitialEditedFieldsMap(),
      });
      setReviewStep("edit");
    } catch {
      setScanStatus("error");
      setOcrError(
        "Unexpected error during local OCR processing. Please retry with a valid image.",
      );
    } finally {
      abortControllerRef.current = null;
      processingLockRef.current = false;
    }
  };

  const isProcessing = scanStatus === "processing";
  const panelTitle =
    reviewStep === "edit"
      ? "Review & edit transaction"
      : reviewStep === "final"
        ? "Duplicate check & final review"
        : reviewStep === "confirmed"
          ? "Review confirmed"
          : "Extraction & review";

  const panelSubtitle =
    reviewStep === "edit"
      ? "Verify OCR suggestions and complete required fields before duplicate checking."
      : reviewStep === "final"
        ? "Review duplicate results and confirm your local review decision."
        : reviewStep === "confirmed"
          ? "Transaction details have been reviewed. No transaction has been saved yet."
          : "Runs offline in a Web Worker — images stay in browser memory until you choose what to do next.";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Receipt Scanner"
        description="Scan UPI screenshots or printed Indian receipts locally in your browser, verify duplicates, and review the extracted transaction details."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <ReceiptUpload
            selectedFile={selectedFile}
            previewUrl={previewUrl}
            dimensions={dimensions}
            validationError={validationError}
            disabled={isProcessing}
            onFileSelect={handleFileSelect}
            onFileRemove={handleFileRemove}
            onDimensionsLoaded={setDimensions}
          />
        </div>

        <section
          aria-label="OCR processing and extracted details"
          className="min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5 lg:col-span-7"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                {panelTitle}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {panelSubtitle}
              </p>
            </div>

            {selectedFile && reviewStep === "scanner" ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={isProcessing}
                  onClick={() => void handleRunOcr()}
                >
                  {scanStatus === "error" ||
                  scanStatus === "cancelled" ||
                  scanStatus === "completed" ? (
                    <>
                      <RotateCcw className="size-4" aria-hidden="true" />
                      {scanStatus === "completed"
                        ? "Re-scan receipt"
                        : "Retry OCR"}
                    </>
                  ) : (
                    <>
                      <ScanLine className="size-4" aria-hidden="true" />
                      Scan receipt locally
                    </>
                  )}
                </Button>
              </div>
            ) : selectedFile && reviewStep === "edit" ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => void handleRunOcr()}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Re-scan receipt
                </Button>
              </div>
            ) : null}
          </div>

          <AnimatePresence mode="wait">
            {isProcessing ? (
              <ReceiptOcrProgress
                key="progress"
                stage={progressStage}
                progress={progressValue}
                message={progressMessage}
                onCancel={handleCancelOcr}
              />
            ) : null}
          </AnimatePresence>

          {ocrError ? (
            <Alert variant="error">
              <div className="space-y-2">
                <p>{ocrError}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleRunOcr()}
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Retry OCR
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleFileRemove}
                  >
                    Remove image
                  </Button>
                </div>
              </div>
            </Alert>
          ) : null}

          {scanStatus === "cancelled" && !ocrError ? (
            <Alert variant="info">
              Receipt OCR processing was cancelled. You can retry whenever ready
              or replace the image.
            </Alert>
          ) : null}

          {emptyOcrNotice ? <Alert variant="info">{emptyOcrNotice}</Alert> : null}

          {parsedResult && reviewDraft && reviewStep === "edit" ? (
            <ReceiptReviewForm
              key={reviewDraft.sessionId}
              parsed={parsedResult.parsed}
              ocrConfidence={parsedResult.ocrConfidence}
              durationMs={parsedResult.durationMs}
              categories={categories}
              paymentMethods={paymentMethods}
              initialValues={reviewDraft.rawValues}
              initialEditedFields={reviewDraft.editedFields}
              referenceLoadError={referenceLoadError}
              onDuplicateSensitiveChange={invalidateDuplicateState}
              onBackToScanner={resetExtractionState}
              onContinueToFinalReview={({
                validated,
                rawValues,
                editedFields,
              }) => {
                setReviewDraft((prev) =>
                  prev
                    ? {
                        ...prev,
                        rawValues,
                        validatedValues: validated,
                        editedFields,
                      }
                    : prev,
                );
                setReviewStep("final");
                void runDuplicateCheck(validated);
              }}
            />
          ) : parsedResult &&
            reviewDraft &&
            reviewDraft.validatedValues &&
            selectedFile &&
            (reviewStep === "final" || reviewStep === "confirmed") ? (
            <ReceiptFinalReview
              review={reviewDraft.validatedValues}
              editedFields={reviewDraft.editedFields}
              refundDetected={parsedResult.parsed.transactionType === "refund"}
              attachmentFile={{
                name: selectedFile.name,
                size: selectedFile.size,
                type: selectedFile.type,
              }}
              categories={categories}
              paymentMethods={paymentMethods}
              isCheckingDuplicates={duplicateState.isChecking}
              duplicateResult={duplicateState.result}
              duplicateAcknowledged={duplicateState.acknowledged}
              confirmed={reviewStep === "confirmed"}
              onAcknowledgeDuplicateChange={(checked) =>
                setDuplicateState((prev) => ({ ...prev, acknowledged: checked }))
              }
              onRecheckDuplicates={() => {
                if (reviewDraft.validatedValues) {
                  void runDuplicateCheck(reviewDraft.validatedValues);
                }
              }}
              onEdit={() => {
                setReviewStep("edit");
              }}
              onBack={() => {
                setReviewStep("edit");
              }}
              onConfirmReview={() => {
                setReviewStep("confirmed");
                toast.success("Review confirmed locally. No transaction was saved.");
              }}
              onScanAnother={handleFileRemove}
            />
          ) : !isProcessing && !ocrError ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-8 text-center">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-surface text-muted-foreground ring-1 ring-border">
                <Shield className="size-4" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-foreground">
                {selectedFile
                  ? "Ready to run local OCR"
                  : "No receipt selected yet"}
              </p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                {selectedFile
                  ? 'Click "Scan receipt locally" above to extract details and review them when ready.'
                  : "Upload or capture a receipt image on the left to begin local scanning and transaction capture."}
              </p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
