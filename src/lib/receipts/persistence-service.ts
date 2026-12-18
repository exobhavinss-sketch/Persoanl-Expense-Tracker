import type { DuplicateDetectionResult } from "./duplicate-detection/types";
import {
  buildReceiptStoragePath,
  coerceSanitizedSummary,
  createCompleteReceiptSchema,
  isValidOwnerStoragePath,
  isValidReceiptIdentifier,
  prepareReceiptUploadSchema,
  RECEIPT_SIGNED_PREVIEW_TTL_SECONDS,
} from "./persistence-schema";
import {
  finalizeReceiptReviewValues,
  type ReceiptReviewValues,
} from "./review-schema";
import type { SanitizedReceiptSummary } from "./types";
import type {
  CategoryOption,
  PaymentMethodOption,
} from "@/lib/transactions/types";

export type ReceiptMetadataRecord = Readonly<{
  id: string;
  userId: string;
  transactionId: string | null;
  storagePath: string;
  extractionStatus: string;
}>;

export type ReceiptPersistenceAdapter = {
  generateUuid: () => string;
  getReferenceOptions: (userId: string) => Promise<
    | {
        ok: true;
        categories: CategoryOption[];
        paymentMethods: PaymentMethodOption[];
      }
    | { ok: false; error: string }
  >;
  checkDuplicates: (
    userId: string,
    input: {
      merchantName: string | null;
      amountPaise: number;
      transactionDate: string;
      transactionReference: string | null;
      transactionType: "expense" | "income";
    },
  ) => Promise<DuplicateDetectionResult>;
  createSignedUploadUrl: (
    storagePath: string,
  ) => Promise<
    | { ok: true; signedUrl: string; token: string; path: string }
    | { ok: false; error: string }
  >;
  createSignedPreviewUrl: (
    storagePath: string,
    expiresInSeconds: number,
  ) => Promise<{ ok: true; signedUrl: string } | { ok: false; error: string }>;
  removeStorageObject: (
    storagePath: string,
  ) => Promise<{ ok: true } | { ok: false; notFound?: boolean; error: string }>;
  findReceiptById: (
    userId: string,
    receiptId: string,
  ) => Promise<
    | { ok: true; receipt: ReceiptMetadataRecord | null }
    | { ok: false; error: string }
  >;
  insertPendingReceipt: (params: {
    id: string;
    userId: string;
    storagePath: string;
    originalFilename: string;
    mimeType: string;
    fileSize: number;
    extractedData: SanitizedReceiptSummary | null;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  deletePendingReceipt: (
    userId: string,
    receiptId: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  confirmReceiptTransactionRpc: (params: {
    receiptId: string;
    transactionType: "expense" | "income";
    merchantName: string;
    amountDecimal: string;
    transactionDate: string;
    transactionTime: string | null;
    categoryId: string;
    paymentMethodId: string;
    spendingType: "need" | "want" | null;
    transactionReference: string | null;
    notes: string | null;
    extractedData: SanitizedReceiptSummary | null;
  }) => Promise<
    | { ok: true; transactionId: string; receiptId: string }
    | { ok: false; error: string; code?: string }
  >;
  deleteReceiptRowOnly: (
    userId: string,
    receiptId: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
};

export type PrepareUploadResult =
  | {
      ok: true;
      receiptId: string;
      storagePath: string;
      uploadToken: string;
      signedUrl: string;
      duplicateResult: DuplicateDetectionResult;
    }
  | {
      ok: false;
      error: string;
      requiresDuplicateAck?: boolean;
      duplicateResult?: DuplicateDetectionResult;
    };

export type CompleteReceiptResult =
  | {
      ok: true;
      transactionId: string;
      receiptId: string;
      alreadySaved?: boolean;
    }
  | {
      ok: false;
      error: string;
      requiresDuplicateAck?: boolean;
      duplicateResult?: DuplicateDetectionResult;
      cleanupWarning?: string;
      storageCleaned?: boolean;
    };

export type ReceiptPreviewResult =
  | { ok: true; signedUrl: string; expiresInSeconds: number }
  | { ok: false; error: string };

export type DeleteReceiptResult =
  | { ok: true; receiptId: string; transactionPreserved: boolean }
  | { ok: false; error: string };

function formatPaiseDecimal(paise: number): string {
  const whole = Math.floor(paise / 100);
  const frac = String(paise % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

function isStorageCleanupComplete(result: {
  ok: boolean;
  notFound?: boolean;
}): boolean {
  return result.ok || Boolean(result.notFound);
}

async function cleanupFailedAttempt(
  adapter: ReceiptPersistenceAdapter,
  userId: string,
  receiptId: string,
  storagePath: string,
  pendingRowMayExist: boolean,
): Promise<{ storageCleaned: boolean; cleanupWarning?: string }> {
  const storageCleanup = await adapter.removeStorageObject(storagePath);
  const storageCleaned = isStorageCleanupComplete(storageCleanup);
  const issues: string[] = [];

  if (pendingRowMayExist) {
    const metadataCleanup = await adapter.deletePendingReceipt(userId, receiptId);
    if (!metadataCleanup.ok) {
      issues.push("pending metadata row");
    }
  }

  if (!storageCleaned) {
    issues.push("uploaded receipt image");
  }

  return {
    storageCleaned,
    cleanupWarning:
      issues.length > 0
        ? `Cleanup incomplete for: ${issues.join(", ")}. Retry or check Receipt History.`
        : undefined,
  };
}

export async function prepareReceiptUploadForUser(
  userId: string | null | undefined,
  rawInput: unknown,
  adapter: ReceiptPersistenceAdapter,
): Promise<PrepareUploadResult> {
  if (!userId) {
    return {
      ok: false,
      error: "Your session has expired. Sign in again to save this transaction.",
    };
  }

  const baseParsed = prepareReceiptUploadSchema.safeParse(rawInput);
  if (!baseParsed.success) {
    return {
      ok: false,
      error:
        baseParsed.error.issues[0]?.message ??
        "Invalid transaction or receipt file details.",
    };
  }

  const { review, file, duplicateAcknowledged, refundDetected } =
    baseParsed.data;

  const refResult = await adapter.getReferenceOptions(userId);
  if (!refResult.ok) {
    return { ok: false, error: refResult.error };
  }

  const schema = createCompleteReceiptSchema({
    categories: refResult.categories,
    paymentMethods: refResult.paymentMethods,
    refundDetected,
  });

  const placeholderReceiptId = adapter.generateUuid();
  const storagePath = buildReceiptStoragePath({
    userId,
    receiptId: placeholderReceiptId,
    originalFilename: file.originalFilename,
    mimeType: file.mimeType,
  });

  const fullValidation = schema.safeParse({
    receiptId: placeholderReceiptId,
    storagePath,
    review,
    file,
    duplicateAcknowledged,
    refundDetected,
  });

  if (!fullValidation.success) {
    return {
      ok: false,
      error:
        fullValidation.error.issues[0]?.message ??
        "Review the highlighted transaction fields before saving.",
    };
  }

  const finalized = finalizeReceiptReviewValues(
    fullValidation.data.review as ReceiptReviewValues,
  );
  if (!finalized) {
    return {
      ok: false,
      error: "Transaction amount, date, or time could not be validated.",
    };
  }

  // Always re-run server-side duplicate check using fresh edited values.
  const duplicateResult = await adapter.checkDuplicates(userId, {
    merchantName: finalized.merchantName || null,
    amountPaise: finalized.amountPaise,
    transactionDate: finalized.transactionDate,
    transactionReference: finalized.transactionReference || null,
    transactionType: finalized.transactionType,
  });

  if (duplicateResult.status === "error") {
    return {
      ok: false,
      error:
        duplicateResult.warnings[0] ??
        "Duplicate checking could not be completed. Please retry.",
      duplicateResult,
    };
  }

  const needsAck =
    duplicateResult.status === "checked" &&
    (duplicateResult.classification === "HIGH" ||
      duplicateResult.classification === "MEDIUM");
  if (needsAck && !duplicateAcknowledged) {
    return {
      ok: false,
      error:
        "Possible duplicate transaction detected. Review and acknowledge it before saving.",
      requiresDuplicateAck: true,
      duplicateResult,
    };
  }

  const signed = await adapter.createSignedUploadUrl(storagePath);
  if (!signed.ok) {
    return {
      ok: false,
      error:
        signed.error ||
        "Could not prepare secure receipt upload. Please try again.",
    };
  }

  return {
    ok: true,
    receiptId: placeholderReceiptId,
    storagePath,
    uploadToken: signed.token,
    signedUrl: signed.signedUrl,
    duplicateResult,
  };
}

export async function completeReceiptTransactionForUser(
  userId: string | null | undefined,
  rawInput: {
    receiptId: string;
    storagePath: string;
    review: ReceiptReviewValues;
    file: { originalFilename: string; mimeType: string; fileSize: number };
    duplicateAcknowledged: boolean;
    refundDetected: boolean;
    extractedSummary?: SanitizedReceiptSummary | null;
  },
  adapter: ReceiptPersistenceAdapter,
): Promise<CompleteReceiptResult> {
  if (!userId) {
    return {
      ok: false,
      error: "Your session has expired. Sign in again to save this transaction.",
    };
  }

  if (!rawInput || typeof rawInput !== "object") {
    return {
      ok: false,
      error: "Invalid receipt confirmation request.",
    };
  }

  const receiptId = rawInput.receiptId;
  const storagePath = rawInput.storagePath;

  if (!isValidReceiptIdentifier(receiptId)) {
    return {
      ok: false,
      error: "Invalid receipt reference.",
    };
  }

  if (
    !isValidOwnerStoragePath({
      storagePath,
      userId,
      receiptId,
    })
  ) {
    return {
      ok: false,
      error: "Invalid receipt storage location for your account.",
    };
  }

  // Scenario E/T: Reconciliation check before re-running persistence on retry.
  const existingCheck = await adapter.findReceiptById(userId, receiptId);
  if (!existingCheck.ok) {
    return {
      ok: false,
      error: "Could not verify the receipt confirmation state. Please retry.",
    };
  }

  let pendingRowExists = false;
  if (existingCheck.receipt) {
    const existing = existingCheck.receipt;

    if (existing.transactionId) {
      return {
        ok: true,
        alreadySaved: true,
        transactionId: existing.transactionId,
        receiptId: existing.id,
      };
    }

    if (existing.userId !== userId || existing.storagePath !== storagePath) {
      return {
        ok: false,
        error:
          "A different pending receipt record already exists for this upload. Retry from the scanner.",
      };
    }

    if (existing.extractionStatus === "confirmed") {
      return {
        ok: false,
        error:
          "Receipt is already marked confirmed. Reload your history before retrying.",
      };
    }

    // Safe resume: an earlier rollback cleanup may have left the pending row
    // and uploaded object in place. Re-validating and retrying the RPC against
    // the same owner-scoped row is idempotent and cannot create a second receipt.
    pendingRowExists = true;
  }

  const refResult = await adapter.getReferenceOptions(userId);
  if (!refResult.ok) {
    return { ok: false, error: refResult.error };
  }

  const schema = createCompleteReceiptSchema({
    categories: refResult.categories,
    paymentMethods: refResult.paymentMethods,
    refundDetected: rawInput.refundDetected,
  });

  const validatedInput = schema.safeParse(rawInput);
  if (!validatedInput.success) {
    const cleanup = await cleanupFailedAttempt(
      adapter,
      userId,
      receiptId,
      storagePath,
      pendingRowExists,
    );
    return {
      ok: false,
      error:
        validatedInput.error.issues[0]?.message ??
        "Transaction validation failed.",
      ...cleanup,
    };
  }

  const finalized = finalizeReceiptReviewValues(
    validatedInput.data.review as ReceiptReviewValues,
  );
  if (!finalized) {
    const cleanup = await cleanupFailedAttempt(
      adapter,
      userId,
      receiptId,
      storagePath,
      pendingRowExists,
    );
    return {
      ok: false,
      error: "Transaction details could not be finalized safely.",
      ...cleanup,
    };
  }

  // Re-verify duplicates right before persistence (do not trust cached client state).
  const dup = await adapter.checkDuplicates(userId, {
    merchantName: finalized.merchantName || null,
    amountPaise: finalized.amountPaise,
    transactionDate: finalized.transactionDate,
    transactionReference: finalized.transactionReference || null,
    transactionType: finalized.transactionType,
  });

  if (dup.status === "error") {
    const cleanup = await cleanupFailedAttempt(
      adapter,
      userId,
      receiptId,
      storagePath,
      pendingRowExists,
    );
    return {
      ok: false,
      error:
        dup.warnings[0] ??
        "Duplicate verification failed before saving. Please retry.",
      ...cleanup,
    };
  }

  const needsAck =
    dup.status === "checked" &&
    (dup.classification === "HIGH" || dup.classification === "MEDIUM");
  if (needsAck && !validatedInput.data.duplicateAcknowledged) {
    const cleanup = await cleanupFailedAttempt(
      adapter,
      userId,
      receiptId,
      storagePath,
      pendingRowExists,
    );
    return {
      ok: false,
      error:
        "New duplicate match detected. Please review and acknowledge before saving.",
      requiresDuplicateAck: true,
      duplicateResult: dup,
      ...cleanup,
    };
  }

  const safeSummary = coerceSanitizedSummary(
    validatedInput.data.extractedSummary ?? null,
  );

  // Step 7: Create pending receipt metadata row unless safely resuming one.
  if (!pendingRowExists) {
    const insertMeta = await adapter.insertPendingReceipt({
      id: validatedInput.data.receiptId,
      userId,
      storagePath: validatedInput.data.storagePath,
      originalFilename: validatedInput.data.file.originalFilename,
      mimeType: validatedInput.data.file.mimeType,
      fileSize: validatedInput.data.file.fileSize,
      extractedData: safeSummary,
    });

    if (!insertMeta.ok) {
      // A concurrent retry can win the metadata insert race. Reconcile before
      // cleaning up so the losing request never deletes the winner's object.
      const concurrent = await adapter.findReceiptById(
        userId,
        validatedInput.data.receiptId,
      );
      if (concurrent.ok && concurrent.receipt) {
        if (concurrent.receipt.transactionId) {
          return {
            ok: true,
            alreadySaved: true,
            transactionId: concurrent.receipt.transactionId,
            receiptId: concurrent.receipt.id,
          };
        }

        return {
          ok: false,
          error:
            "This receipt is already being saved by another request. Retry after it finishes.",
        };
      }

      // Scenario C: Remove uploaded storage object if metadata creation failed.
      const cleanup = await cleanupFailedAttempt(
        adapter,
        userId,
        receiptId,
        storagePath,
        false,
      );
      return {
        ok: false,
        error:
          insertMeta.error ||
          "We couldn't save receipt metadata. No transaction was created.",
        ...cleanup,
      };
    }
  }

  // Step 8: Atomic RPC inserting transaction + linking receipt in one DB transaction.
  const rpcResult = await adapter.confirmReceiptTransactionRpc({
    receiptId: validatedInput.data.receiptId,
    transactionType: finalized.transactionType,
    merchantName: finalized.merchantName,
    amountDecimal: formatPaiseDecimal(finalized.amountPaise),
    transactionDate: finalized.transactionDate,
    transactionTime: finalized.transactionTime || null,
    categoryId: finalized.categoryId,
    paymentMethodId: finalized.paymentMethodId,
    spendingType:
      finalized.transactionType === "expense" &&
      (finalized.spendingType === "need" || finalized.spendingType === "want")
        ? finalized.spendingType
        : null,
    transactionReference: finalized.transactionReference || null,
    notes: finalized.notes || null,
    extractedData: safeSummary,
  });

  if (!rpcResult.ok) {
    // Scenario S/T: a concurrent or lost-response request may have linked the
    // receipt already. Reconcile before cleanup so we never delete the winner's
    // storage object or report a false failure.
    const reconciled = await adapter.findReceiptById(
      userId,
      validatedInput.data.receiptId,
    );
    if (reconciled.ok && reconciled.receipt?.transactionId) {
      return {
        ok: true,
        alreadySaved: true,
        transactionId: reconciled.receipt.transactionId,
        receiptId: reconciled.receipt.id,
      };
    }

    // Scenario D: DB transaction rolled back; clean up pending metadata and uploaded image.
    const cleanup = await cleanupFailedAttempt(
      adapter,
      userId,
      validatedInput.data.receiptId,
      validatedInput.data.storagePath,
      true,
    );

    const migrationMissing =
      rpcResult.code === "PGRST202" ||
      rpcResult.code === "42883" ||
      /confirm_receipt_transaction/i.test(rpcResult.error);

    return {
      ok: false,
      error: migrationMissing
        ? "Database migration 016 (confirm_receipt_transaction) must be applied in Supabase SQL Editor before saving transactions."
        : rpcResult.error ||
          "Transaction confirmation failed and was rolled back. Please retry.",
      ...cleanup,
    };
  }

  return {
    ok: true,
    transactionId: rpcResult.transactionId,
    receiptId: rpcResult.receiptId,
  };
}

export async function getReceiptPreviewUrlForUser(
  userId: string | null | undefined,
  receiptId: string,
  adapter: ReceiptPersistenceAdapter,
): Promise<ReceiptPreviewResult> {
  if (!userId) {
    return {
      ok: false,
      error: "Authentication required to preview receipts.",
    };
  }

  if (!isValidReceiptIdentifier(receiptId)) {
    return {
      ok: false,
      error: "Invalid receipt identifier.",
    };
  }

  const found = await adapter.findReceiptById(userId, receiptId);
  if (!found.ok || !found.receipt) {
    return {
      ok: false,
      error: "Receipt could not be found or access was denied.",
    };
  }

  if (
    !isValidOwnerStoragePath({
      storagePath: found.receipt.storagePath,
      userId,
      receiptId: found.receipt.id,
    })
  ) {
    return {
      ok: false,
      error: "Receipt storage location failed ownership verification.",
    };
  }

  const signed = await adapter.createSignedPreviewUrl(
    found.receipt.storagePath,
    RECEIPT_SIGNED_PREVIEW_TTL_SECONDS,
  );
  if (!signed.ok) {
    return {
      ok: false,
      error: "Could not create temporary signed receipt preview. Please retry.",
    };
  }

  return {
    ok: true,
    signedUrl: signed.signedUrl,
    expiresInSeconds: RECEIPT_SIGNED_PREVIEW_TTL_SECONDS,
  };
}

/**
 * Deletes receipt storage object and receipt metadata row strictly for the owner.
 * Never deletes the linked transaction (007 FK is receipts -> transactions only).
 */
export async function deleteReceiptForUser(
  userId: string | null | undefined,
  receiptId: string,
  adapter: ReceiptPersistenceAdapter,
): Promise<DeleteReceiptResult> {
  if (!userId) {
    return {
      ok: false,
      error: "Authentication required to delete receipts.",
    };
  }

  if (!isValidReceiptIdentifier(receiptId)) {
    return {
      ok: false,
      error: "Invalid receipt identifier.",
    };
  }

  const found = await adapter.findReceiptById(userId, receiptId);
  if (!found.ok || !found.receipt) {
    return {
      ok: false,
      error: "Receipt could not be found or you do not have permission.",
    };
  }

  if (
    !isValidOwnerStoragePath({
      storagePath: found.receipt.storagePath,
      userId,
      receiptId: found.receipt.id,
    })
  ) {
    return {
      ok: false,
      error: "Receipt storage location failed ownership verification.",
    };
  }

  const storageRes = await adapter.removeStorageObject(found.receipt.storagePath);
  if (!storageRes.ok && !storageRes.notFound) {
    return {
      ok: false,
      error:
        "Could not delete receipt file from private storage. No metadata was removed; please retry.",
    };
  }

  const rowRes = await adapter.deleteReceiptRowOnly(userId, found.receipt.id);
  if (!rowRes.ok) {
    return {
      ok: false,
      error:
        "Receipt image was removed, but deleting receipt metadata failed. Please refresh and retry.",
    };
  }

  return {
    ok: true,
    receiptId: found.receipt.id,
    transactionPreserved: Boolean(found.receipt.transactionId),
  };
}
