import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(repoRoot, "src", `${specifier.slice(2)}.ts`);
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      context.parentURL &&
      !context.parentURL.includes("/node_modules/")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const directFile = path.join(parentDir, `${specifier}.ts`);
      if (fs.existsSync(directFile)) {
        return { shortCircuit: true, url: pathToFileURL(directFile).href };
      }
      const indexFile = path.join(parentDir, specifier, "index.ts");
      if (fs.existsSync(indexFile)) {
        return { shortCircuit: true, url: pathToFileURL(indexFile).href };
      }
    }

    return nextResolve(specifier, context);
  },
});

const {
  buildReceiptStoragePath,
  coerceSanitizedSummary,
  isValidOwnerStoragePath,
  RECEIPT_SIGNED_PREVIEW_TTL_SECONDS,
  sanitizeReceiptFilename,
} = await import(
  pathToFileURL(
    path.join(repoRoot, "src/lib/receipts/persistence-schema.ts"),
  ).href
);
const {
  completeReceiptTransactionForUser,
  deleteReceiptForUser,
  getReceiptPreviewUrlForUser,
  prepareReceiptUploadForUser,
} = await import(
  pathToFileURL(
    path.join(repoRoot, "src/lib/receipts/persistence-service.ts"),
  ).href
);

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const CAT_EXPENSE_FOOD = "33333333-3333-4333-8333-333333333333";
const CAT_INCOME_SALARY = "44444444-4444-4444-8444-444444444444";
const PM_GPAY = "55555555-5555-4555-8555-555555555555";
const RECEIPT_1 = "66666666-6666-4666-8666-666666666666";
const MISSING_UUID = "99999999-9999-4999-8999-999999999999";

const VALID_REVIEW = {
  merchantName: "McDonald's",
  amount: "250.00",
  transactionType: "expense",
  transactionDate: "2026-12-18",
  transactionTime: "14:30",
  paymentMethodId: PM_GPAY,
  categoryId: CAT_EXPENSE_FOOD,
  spendingType: "want",
  transactionReference: "123456789012",
  notes: "Lunch receipt",
  refundRepresentationConfirmed: false,
};

const VALID_FILE = {
  originalFilename: "mcdonalds-receipt.png",
  mimeType: "image/png",
  fileSize: 45_120,
};

const NONE_DUPLICATE_RESULT = {
  status: "checked",
  classification: "NONE",
  matches: [],
  warnings: [],
  searchMetadata: {
    checkedCandidateCount: 0,
    candidateLimitReached: false,
    dateToleranceDays: 1,
  },
};

const HIGH_DUPLICATE_RESULT = {
  status: "checked",
  classification: "HIGH",
  matches: [
    {
      transactionId: "tx-dup",
      merchantName: "McDonald's",
      amountPaise: 25000,
      transactionDate: "2026-12-18",
      transactionType: "expense",
      matchReasons: ["Exact transaction reference match"],
      classification: "HIGH",
      score: 100,
      referenceConflict: false,
    },
  ],
  warnings: [],
  searchMetadata: {
    checkedCandidateCount: 1,
    candidateLimitReached: false,
    dateToleranceDays: 1,
  },
};

const MEDIUM_DUPLICATE_RESULT = {
  status: "checked",
  classification: "MEDIUM",
  matches: [
    {
      transactionId: "tx-dup-medium",
      merchantName: "Mcdonalds India",
      amountPaise: 25000,
      transactionDate: "2026-12-18",
      transactionType: "expense",
      matchReasons: ["Similar merchant name", "Exact amount and date match"],
      classification: "MEDIUM",
      score: 78,
      referenceConflict: false,
    },
  ],
  warnings: [],
  searchMetadata: {
    checkedCandidateCount: 1,
    candidateLimitReached: false,
    dateToleranceDays: 1,
  },
};

const DUPLICATE_ERROR_RESULT = {
  status: "error",
  classification: "NONE",
  matches: [],
  warnings: ["Duplicate checking could not be completed. Please retry."],
  searchMetadata: {
    checkedCandidateCount: 0,
    candidateLimitReached: false,
    dateToleranceDays: 1,
  },
};

function createMockHarness(overrides = {}) {
  const storageObjects = new Set();
  const receiptsTable = new Map();
  const transactionsTable = new Map();
  const calls = {
    createSignedUploadUrl: 0,
    createSignedPreviewUrl: 0,
    removeStorageObject: 0,
    confirmReceiptTransactionRpc: 0,
  };

  const adapter = {
    generateUuid: () => crypto.randomUUID(),
    getReferenceOptions: async (userId) =>
      userId === USER_A
        ? {
            ok: true,
            categories: [
              {
                id: CAT_EXPENSE_FOOD,
                name: "Food",
                transactionType: "expense",
                icon: "utensils",
                color: "#EF4444",
                isDefault: true,
              },
              {
                id: CAT_INCOME_SALARY,
                name: "Salary",
                transactionType: "income",
                icon: "briefcase",
                color: "#16A34A",
                isDefault: true,
              },
            ],
            paymentMethods: [
              {
                id: PM_GPAY,
                name: "Google Pay",
                paymentType: "upi",
                isDefault: false,
              },
            ],
          }
        : { ok: true, categories: [], paymentMethods: [] },
    checkDuplicates: async () => NONE_DUPLICATE_RESULT,
    createSignedUploadUrl: async (storagePath) => {
      calls.createSignedUploadUrl += 1;
      return {
        ok: true,
        signedUrl: `https://example.supabase.co/storage/v1/object/upload/sign/receipts/${storagePath}?token=mock-token`,
        token: "mock-token",
        path: storagePath,
      };
    },
    createSignedPreviewUrl: async (storagePath, expiresInSeconds) => {
      calls.createSignedPreviewUrl += 1;
      return {
        ok: true,
        signedUrl: `https://example.supabase.co/storage/v1/object/sign/receipts/${storagePath}?token=preview-${expiresInSeconds}`,
      };
    },
    removeStorageObject: async (storagePath) => {
      calls.removeStorageObject += 1;
      if (!storageObjects.has(storagePath)) {
        return { ok: false, notFound: true, error: "Object not found" };
      }
      storageObjects.delete(storagePath);
      return { ok: true };
    },
    findReceiptById: async (userId, receiptId) => {
      const row = receiptsTable.get(receiptId);
      if (!row || row.userId !== userId) {
        return { ok: true, receipt: null };
      }
      return { ok: true, receipt: { ...row } };
    },
    insertPendingReceipt: async (params) => {
      if (receiptsTable.has(params.id)) {
        return {
          ok: false,
          error: "duplicate key value violates unique constraint",
        };
      }
      receiptsTable.set(params.id, {
        id: params.id,
        userId: params.userId,
        transactionId: null,
        storagePath: params.storagePath,
        originalFilename: params.originalFilename,
        mimeType: params.mimeType,
        fileSize: params.fileSize,
        extractionStatus: "pending",
        extractedData: params.extractedData,
      });
      return { ok: true };
    },
    deletePendingReceipt: async (userId, receiptId) => {
      const row = receiptsTable.get(receiptId);
      if (row && row.userId === userId && row.transactionId === null) {
        receiptsTable.delete(receiptId);
      }
      return { ok: true };
    },
    confirmReceiptTransactionRpc: async (params) => {
      calls.confirmReceiptTransactionRpc += 1;
      const existing = receiptsTable.get(params.receiptId);
      if (!existing) {
        return { ok: false, error: "Receipt not found", code: "P0002" };
      }
      if (existing.transactionId) {
        return {
          ok: false,
          error: "Receipt is already linked to a transaction.",
          code: "23505",
        };
      }
      const txId = crypto.randomUUID();
      transactionsTable.set(txId, {
        id: txId,
        userId: existing.userId,
        amount: params.amountDecimal,
        amountDecimal: params.amountDecimal,
        transactionType: params.transactionType,
        merchantName: params.merchantName,
        categoryId: params.categoryId,
        paymentMethodId: params.paymentMethodId,
        spendingType: params.spendingType,
        transactionDate: params.transactionDate,
        transactionTime: params.transactionTime,
        transactionReference: params.transactionReference,
        notes: params.notes,
        source: "screenshot",
        extractedData: params.extractedData,
      });
      receiptsTable.set(existing.id, {
        ...existing,
        transactionId: txId,
        extractionStatus: "confirmed",
      });
      return { ok: true, transactionId: txId, receiptId: existing.id };
    },
    deleteReceiptRowOnly: async (userId, receiptId) => {
      const row = receiptsTable.get(receiptId);
      if (row && row.userId === userId) {
        receiptsTable.delete(receiptId);
      }
      return { ok: true };
    },
    ...overrides,
  };

  return { adapter, storageObjects, receiptsTable, transactionsTable, calls };
}

function seedPendingReceipt(harness, storagePath) {
  harness.storageObjects.add(storagePath);
  harness.receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: null,
    storagePath,
    extractionStatus: "pending",
  });
}

function completionInput(overrides = {}) {
  return {
    receiptId: RECEIPT_1,
    storagePath: `${USER_A}/${RECEIPT_1}/mcdonalds-receipt.png`,
    review: VALID_REVIEW,
    file: VALID_FILE,
    duplicateAcknowledged: false,
    refundDetected: false,
    ...overrides,
  };
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// A. Valid receipt upload preparation + owner-scoped filename sanitization
test("A. Valid receipt upload generates owner-scoped storage path and signed upload token without creating rows", async () => {
  const { adapter, receiptsTable, transactionsTable, calls } =
    createMockHarness({ generateUuid: () => RECEIPT_1 });
  const res = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: { ...VALID_FILE, originalFilename: "../../my receipt (1).png" },
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(res.ok, true);
  assert.equal(res.receiptId, RECEIPT_1);
  assert.equal(res.uploadToken, "mock-token");
  assert.equal(sanitizeReceiptFilename("../../my receipt (1).png", "image/png"), "my_receipt_1.png");
  assert.equal(sanitizeReceiptFilename("../../scan.pdf", "image/png"), "scan.png");
  assert.equal(
    res.storagePath,
    `${USER_A}/${RECEIPT_1}/${sanitizeReceiptFilename("../../my receipt (1).png", "image/png")}`,
  );
  assert.equal(res.storagePath, `${USER_A}/${RECEIPT_1}/my_receipt_1.png`);
  assert.equal(res.storagePath.includes(".."), false);
  assert.equal(res.storagePath.split("/").length, 3);
  assert.equal(calls.createSignedUploadUrl, 1);
  assert.equal(receiptsTable.size, 0);
  assert.equal(transactionsTable.size, 0);
});

// B. Invalid MIME type
test("B. Unsupported MIME type is rejected before any storage URL or DB operation", async () => {
  const { adapter, receiptsTable, transactionsTable, calls } =
    createMockHarness();
  const res = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: {
        originalFilename: "statement.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
      },
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /JPEG, PNG, or WebP|Unsupported/i);
  assert.equal(calls.createSignedUploadUrl, 0);
  assert.equal(receiptsTable.size, 0);
  assert.equal(transactionsTable.size, 0);
});

// C. File larger than 10 MB
test("C. Files larger than 10 MB are rejected server-side before signing", async () => {
  const { adapter, calls } = createMockHarness();
  const res = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: { ...VALID_FILE, fileSize: 10 * 1024 * 1024 + 1 },
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /10 MB|exceeds/i);
  assert.equal(calls.createSignedUploadUrl, 0);
});

// D. Empty receipt file
test("D. Empty receipt file (0 bytes) is rejected server-side before signing", async () => {
  const { adapter, calls } = createMockHarness();
  const res = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: { ...VALID_FILE, fileSize: 0 },
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(res.ok, false);
  assert.equal(calls.createSignedUploadUrl, 0);
});

// E. Signed upload URL generation failure creates zero DB rows
test("E. Signed upload URL failure aborts cleanly without touching receipts or transactions", async () => {
  const { adapter, receiptsTable, transactionsTable } = createMockHarness({
    createSignedUploadUrl: async () => ({
      ok: false,
      error: "Storage signing unavailable",
    }),
  });
  const res = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(res.ok, false);
  assert.equal(res.storagePath, undefined);
  assert.equal(receiptsTable.size, 0);
  assert.equal(transactionsTable.size, 0);
});

// F. Storage path traversal / forged storage path fails safely
test("F. Forged or cross-user storage paths and malformed requests are rejected without cleanup of foreign objects", async () => {
  const foreignPath = `${USER_B}/${RECEIPT_1}/stolen.png`;
  const { adapter, storageObjects, transactionsTable, calls } =
    createMockHarness();
  storageObjects.add(foreignPath);

  const res = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath: foreignPath }),
    adapter,
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /storage location/i);
  assert.equal(storageObjects.has(foreignPath), true);
  assert.equal(calls.removeStorageObject, 0);
  assert.equal(transactionsTable.size, 0);

  const traversal = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({
      storagePath: `${USER_A}/${RECEIPT_1}/../escape.png`,
    }),
    adapter,
  );
  assert.equal(traversal.ok, false);
  assert.equal(calls.removeStorageObject, 0);

  const malformed = await completeReceiptTransactionForUser(
    USER_A,
    null,
    adapter,
  );
  assert.equal(malformed.ok, false);

  const badReceiptId = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ receiptId: "not-a-uuid" }),
    adapter,
  );
  assert.equal(badReceiptId.ok, false);
  assert.equal(calls.removeStorageObject, 0);
  assert.equal(transactionsTable.size, 0);
});

// G. Receipt metadata creation succeeds alongside atomic confirm
test("G. Pending receipt metadata includes sanitized filename path, mime, size, sanitized summary and no raw OCR", async () => {
  let capturedMeta = null;
  const { adapter, storageObjects, receiptsTable, transactionsTable } =
    createMockHarness();
  const originalInsertPendingReceipt = adapter.insertPendingReceipt;
  adapter.insertPendingReceipt = async (params) => {
    capturedMeta = params;
    return originalInsertPendingReceipt(params);
  };

  const storagePath = buildReceiptStoragePath({
    userId: USER_A,
    receiptId: RECEIPT_1,
    originalFilename: VALID_FILE.originalFilename,
    mimeType: VALID_FILE.mimeType,
  });
  storageObjects.add(storagePath);

  const res = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({
      storagePath,
      extractedSummary: {
        merchantName: "McDonald's OTP: 482910",
        amount: 250,
        amountPaise: 25000,
        currency: "INR",
        transactionDate: "2026-12-18",
        transactionTime: "14:30",
        paymentMethodHint: "Google Pay",
        transactionReference: "A/C 123456789012",
        transactionType: "expense",
        confidence: {
          merchant: 0.9,
          amount: 0.95,
          date: 0.9,
          time: 0.9,
          paymentMethod: 0.95,
          reference: 0.9,
          transactionType: 0.9,
        },
        warnings: ["OTP: 991122 detected"],
        rawText: "RAW OCR TEXT SHOULD NEVER BE STORED",
      },
    }),
    adapter,
  );

  assert.equal(res.ok, true);
  assert.ok(capturedMeta);
  assert.equal(capturedMeta.id, RECEIPT_1);
  assert.equal(capturedMeta.userId, USER_A);
  assert.equal(capturedMeta.storagePath, storagePath);
  assert.equal(capturedMeta.storagePath.includes(USER_B), false);
  assert.equal(capturedMeta.originalFilename, VALID_FILE.originalFilename);
  assert.equal(capturedMeta.mimeType, "image/png");
  assert.equal(capturedMeta.fileSize, VALID_FILE.fileSize);
  assert.ok(capturedMeta.extractedData);
  assert.equal("rawText" in capturedMeta.extractedData, false);
  assert.equal(
    JSON.stringify(capturedMeta.extractedData).includes("RAW OCR TEXT"),
    false,
  );
  assert.equal(capturedMeta.extractedData.merchantName.includes("482910"), false);
  assert.equal(capturedMeta.extractedData.warnings[0].includes("991122"), false);
  assert.equal(
    capturedMeta.extractedData.transactionReference.includes("123456789012"),
    false,
  );
  assert.equal(receiptsTable.get(RECEIPT_1).extractionStatus, "confirmed");
  assert.equal(transactionsTable.size, 1);
});

// H. Transaction validation failure cleans up orphaned upload
test("H. Server validation failure rejects save and cleans uploaded storage object", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable } =
    createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  storageObjects.add(storagePath);

  const res = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({
      storagePath,
      review: { ...VALID_REVIEW, amount: "0.00" },
    }),
    adapter,
  );
  assert.equal(res.ok, false);
  assert.equal(res.storageCleaned, true);
  assert.equal(res.cleanupWarning, undefined);
  assert.equal(storageObjects.has(storagePath), false);
  assert.equal(receiptsTable.size, 0);
  assert.equal(transactionsTable.size, 0);
});

// I. Category ownership & type validation
test("I. Wrong-type, missing, or cross-user category UUIDs are rejected server-side", async () => {
  const { adapter, calls } = createMockHarness();
  const wrongType = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: { ...VALID_REVIEW, categoryId: CAT_INCOME_SALARY },
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(wrongType.ok, false);

  const unknownCategory = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: { ...VALID_REVIEW, categoryId: MISSING_UUID },
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(unknownCategory.ok, false);

  const foreignUser = await prepareReceiptUploadForUser(
    USER_B,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(foreignUser.ok, false);
  assert.equal(calls.createSignedUploadUrl, 0);
});

// J. Payment method ownership validation
test("J. Foreign payment method UUID is rejected server-side", async () => {
  const { adapter, calls } = createMockHarness();
  const res = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: {
        ...VALID_REVIEW,
        paymentMethodId: MISSING_UUID,
      },
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(res.ok, false);
  assert.equal(calls.createSignedUploadUrl, 0);
});

// K. Invalid Needs/Wants value
test("K. Invalid Needs/Wants combinations are rejected server-side", async () => {
  const { adapter, calls } = createMockHarness();
  const incomeWithSpending = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: {
        ...VALID_REVIEW,
        transactionType: "income",
        categoryId: CAT_INCOME_SALARY,
        spendingType: "need",
      },
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(incomeWithSpending.ok, false);

  const expenseWithoutSpending = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: {
        ...VALID_REVIEW,
        spendingType: "",
      },
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(expenseWithoutSpending.ok, false);
  assert.equal(calls.createSignedUploadUrl, 0);
});

// L. Duplicate HIGH acknowledgment required
test("L. Unacknowledged HIGH duplicate blocks upload/save and allows explicit acknowledgment", async () => {
  const { adapter, calls, receiptsTable } = createMockHarness({
    checkDuplicates: async () => HIGH_DUPLICATE_RESULT,
  });

  const blocked = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(blocked.ok, false);
  assert.equal(blocked.requiresDuplicateAck, true);
  assert.equal(blocked.duplicateResult.classification, "HIGH");
  assert.equal(calls.createSignedUploadUrl, 0);

  const allowed = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: true,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(allowed.ok, true);
  assert.equal(allowed.duplicateResult.classification, "HIGH");
  assert.equal(calls.createSignedUploadUrl, 1);
  assert.equal(receiptsTable.size, 0);
});

// M. Duplicate MEDIUM acknowledgment required
test("M. Unacknowledged MEDIUM duplicate requires explicit acknowledgment", async () => {
  const { adapter, calls } = createMockHarness({
    checkDuplicates: async () => MEDIUM_DUPLICATE_RESULT,
  });

  const blocked = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(blocked.ok, false);
  assert.equal(blocked.requiresDuplicateAck, true);
  assert.equal(blocked.duplicateResult.classification, "MEDIUM");
  assert.equal(calls.createSignedUploadUrl, 0);

  const allowed = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: true,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(allowed.ok, true);
  assert.equal(allowed.duplicateResult.classification, "MEDIUM");
});

// N. Duplicate checking failure blocks save safely
test("N. Duplicate check failure aborts preparation without silently proceeding", async () => {
  const { adapter, calls, receiptsTable } = createMockHarness({
    checkDuplicates: async () => DUPLICATE_ERROR_RESULT,
  });

  const res = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: true,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(res.ok, false);
  assert.equal(res.duplicateResult.status, "error");
  assert.equal(calls.createSignedUploadUrl, 0);
  assert.equal(receiptsTable.size, 0);
});

// O. Successful atomic transaction/receipt linking
test("O. Atomic persistence inserts transaction, links receipt, and sets confirmed status", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable } =
    createMockHarness({ generateUuid: () => RECEIPT_1 });
  const prep = await prepareReceiptUploadForUser(
    USER_A,
    {
      review: VALID_REVIEW,
      file: VALID_FILE,
      duplicateAcknowledged: false,
      refundDetected: false,
    },
    adapter,
  );
  assert.equal(prep.ok, true);
  storageObjects.add(prep.storagePath);

  const comp = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({
      receiptId: prep.receiptId,
      storagePath: prep.storagePath,
    }),
    adapter,
  );
  assert.equal(comp.ok, true);
  assert.equal(transactionsTable.size, 1);
  assert.equal(receiptsTable.get(RECEIPT_1).transactionId, comp.transactionId);
  assert.equal(receiptsTable.get(RECEIPT_1).extractionStatus, "confirmed");

  const tx = transactionsTable.get(comp.transactionId);
  assert.equal(tx.userId, USER_A);
  assert.equal(tx.amountDecimal, "250.00");
  assert.equal(tx.transactionType, "expense");
  assert.equal(tx.merchantName, "McDonald's");
  assert.equal(tx.categoryId, CAT_EXPENSE_FOOD);
  assert.equal(tx.paymentMethodId, PM_GPAY);
  assert.equal(tx.spendingType, "want");
  assert.equal(tx.transactionDate, "2026-12-18");
  assert.equal(tx.transactionTime, "14:30");
  assert.equal(tx.transactionReference, "123456789012");
  assert.equal(tx.notes, "Lunch receipt");
  assert.equal(tx.source, "screenshot");
  assert.equal(storageObjects.has(prep.storagePath), true);
});

// P. RPC rollback + cleanup
test("P. RPC failure rolls back transaction, deletes pending metadata, and removes uploaded file", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable } =
    createMockHarness({
      confirmReceiptTransactionRpc: async () => ({
        ok: false,
        error: "Simulated DB constraint failure",
        code: "23514",
      }),
    });
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  storageObjects.add(storagePath);

  const res = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath }),
    adapter,
  );
  assert.equal(res.ok, false);
  assert.equal(res.storageCleaned, true);
  assert.equal(res.cleanupWarning, undefined);
  assert.equal(transactionsTable.size, 0);
  assert.equal(receiptsTable.size, 0);
  assert.equal(storageObjects.has(storagePath), false);
});

// Q. Receipt already linked
test("Q. Receipt already linked to a transaction reconciles without creating a second transaction", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable, calls } =
    createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  const linkedTxId = "77777777-7777-4777-8777-777777777777";
  storageObjects.add(storagePath);
  transactionsTable.set(linkedTxId, {
    id: linkedTxId,
    userId: USER_A,
    amount: "250.00",
  });
  receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: linkedTxId,
    storagePath,
    extractionStatus: "confirmed",
  });

  const res = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath }),
    adapter,
  );
  assert.equal(res.ok, true);
  assert.equal(res.alreadySaved, true);
  assert.equal(res.transactionId, linkedTxId);
  assert.equal(res.receiptId, RECEIPT_1);
  assert.equal(transactionsTable.size, 1);
  assert.equal(calls.confirmReceiptTransactionRpc, 0);
  assert.equal(storageObjects.has(storagePath), true);

  // Direct mock RPC guard also rejects double linking if invoked.
  const direct = await adapter.confirmReceiptTransactionRpc({
    receiptId: RECEIPT_1,
    transactionType: "expense",
    merchantName: "Test",
    amountDecimal: "10.00",
    transactionDate: "2026-12-18",
    transactionTime: null,
    categoryId: CAT_EXPENSE_FOOD,
    paymentMethodId: PM_GPAY,
    spendingType: "want",
    transactionReference: null,
    notes: null,
    extractedData: null,
  });
  assert.equal(direct.ok, false);
  assert.equal(transactionsTable.size, 1);
});

// R. Double submission idempotency
test("R. Repeated double submission returns alreadySaved and keeps one transaction and storage object", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable } =
    createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  storageObjects.add(storagePath);

  const first = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath }),
    adapter,
  );
  assert.equal(first.ok, true);

  const second = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath }),
    adapter,
  );
  assert.equal(second.ok, true);
  assert.equal(second.alreadySaved, true);
  assert.equal(second.transactionId, first.transactionId);
  assert.equal(second.receiptId, RECEIPT_1);
  assert.equal(transactionsTable.size, 1);
  assert.equal(receiptsTable.get(RECEIPT_1).transactionId, first.transactionId);
  assert.equal(storageObjects.has(storagePath), true);
});

// S. Concurrent confirmation
test("S. Concurrent confirmation attempts for the same receipt create exactly one transaction and never delete storage", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable } =
    createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  seedPendingReceipt(
    { storageObjects, receiptsTable },
    storagePath,
  );

  const [a, b] = await Promise.all([
    completeReceiptTransactionForUser(
      USER_A,
      completionInput({ storagePath }),
      adapter,
    ),
    completeReceiptTransactionForUser(
      USER_A,
      completionInput({ storagePath }),
      adapter,
    ),
  ]);

  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(transactionsTable.size, 1);
  assert.equal(
    (a.alreadySaved ? 1 : 0) + (b.alreadySaved ? 1 : 0),
    a.transactionId === b.transactionId ? (a.alreadySaved || b.alreadySaved ? 1 : 0) : 0,
  );
  assert.equal(receiptsTable.size, 1);
  assert.equal(receiptsTable.get(RECEIPT_1).extractionStatus, "confirmed");
  assert.equal(storageObjects.has(storagePath), true);
});

// T. Lost response reconciliation
test("T. Lost RPC response after commit reconciles to alreadySaved without deleting receipt storage", async () => {
  const base = createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  const adapter = {
    ...base.adapter,
    confirmReceiptTransactionRpc: async (params) => {
      const committed = await base.adapter.confirmReceiptTransactionRpc(params);
      if (committed.ok) {
        // Simulate the browser/server losing the successful response.
        return {
          ok: false,
          error: "network timeout after commit",
          code: "ETIMEDOUT",
        };
      }
      return committed;
    },
  };
  base.storageObjects.add(storagePath);

  const res = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath }),
    adapter,
  );
  assert.equal(res.ok, true);
  assert.equal(res.alreadySaved, true);
  assert.equal(base.transactionsTable.size, 1);
  assert.equal(base.receiptsTable.size, 1);
  assert.equal(
    base.receiptsTable.get(RECEIPT_1).transactionId,
    res.transactionId,
  );
  assert.equal(base.storageObjects.has(storagePath), true);
});

// U. Cleanup after failed metadata creation
test("U. Failed metadata insert removes storage when possible and surfaces cleanup warning when removal fails", async () => {
  const cleanupOk = createMockHarness({
    insertPendingReceipt: async () => ({ ok: false, error: "DB error" }),
  });
  const pathA = `${USER_A}/${RECEIPT_1}/receipt.png`;
  cleanupOk.storageObjects.add(pathA);
  const resA = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath: pathA }),
    cleanupOk.adapter,
  );
  assert.equal(resA.ok, false);
  assert.equal(resA.storageCleaned, true);
  assert.equal(resA.cleanupWarning, undefined);
  assert.equal(cleanupOk.storageObjects.has(pathA), false);
  assert.equal(cleanupOk.receiptsTable.size, 0);
  assert.equal(cleanupOk.transactionsTable.size, 0);

  const cleanupFailed = createMockHarness({
    insertPendingReceipt: async () => ({ ok: false, error: "DB error" }),
    removeStorageObject: async () => ({
      ok: false,
      error: "Storage delete blocked",
    }),
  });
  const pathB = `${USER_A}/${RECEIPT_1}/receipt.png`;
  cleanupFailed.storageObjects.add(pathB);
  const resB = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath: pathB }),
    cleanupFailed.adapter,
  );
  assert.equal(resB.ok, false);
  assert.equal(resB.storageCleaned, false);
  assert.ok(resB.cleanupWarning);
  assert.equal(cleanupFailed.storageObjects.has(pathB), true);
  assert.equal(cleanupFailed.receiptsTable.size, 0);
  assert.equal(cleanupFailed.transactionsTable.size, 0);
});

// V. Rollback cleanup failure + safe retry resume
test("V. Incomplete RPC rollback cleanup surfaces a warning and retry safely resumes the same pending receipt", async () => {
  const base = createMockHarness();
  let firstAttempt = true;
  const adapter = {
    ...base.adapter,
    confirmReceiptTransactionRpc: async (params) => {
      if (firstAttempt) {
        return {
          ok: false,
          error: "Simulated transient RPC failure",
          code: "23514",
        };
      }
      return base.adapter.confirmReceiptTransactionRpc(params);
    },
    removeStorageObject: async (storagePath) => {
      if (firstAttempt) {
        return { ok: false, error: "Storage delete blocked" };
      }
      return base.adapter.removeStorageObject(storagePath);
    },
    deletePendingReceipt: async (userId, receiptId) => {
      if (firstAttempt) {
        return { ok: false, error: "Pending row delete blocked" };
      }
      return base.adapter.deletePendingReceipt(userId, receiptId);
    },
  };
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  base.storageObjects.add(storagePath);

  const failed = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath }),
    adapter,
  );
  assert.equal(failed.ok, false);
  assert.equal(failed.storageCleaned, false);
  assert.match(failed.cleanupWarning, /pending metadata row|uploaded receipt image/i);
  assert.equal(base.receiptsTable.size, 1);
  assert.equal(base.receiptsTable.get(RECEIPT_1).transactionId, null);
  assert.equal(base.storageObjects.has(storagePath), true);
  assert.equal(base.transactionsTable.size, 0);

  firstAttempt = false;
  const retried = await completeReceiptTransactionForUser(
    USER_A,
    completionInput({ storagePath }),
    adapter,
  );
  assert.equal(retried.ok, true);
  assert.equal(base.transactionsTable.size, 1);
  assert.equal(base.receiptsTable.size, 1);
  assert.equal(base.receiptsTable.get(RECEIPT_1).transactionId, retried.transactionId);
  assert.equal(base.receiptsTable.get(RECEIPT_1).extractionStatus, "confirmed");
  assert.equal(base.storageObjects.has(storagePath), true);
});

// W. History ownership/scoping
test("W. Receipt history query is authenticated, user-scoped, paginated, and excludes storage paths/signed URLs", () => {
  const historySrc = fs.readFileSync(
    path.join(repoRoot, "src/lib/receipts/history-queries.ts"),
    "utf8",
  );
  assert.ok(historySrc.includes('.from("receipts")'));
  assert.ok(historySrc.includes('.eq("user_id", userId)'));
  assert.equal(
    (historySrc.match(/\.eq\("user_id", userId\)/g) ?? []).length >= 2,
    true,
  );
  assert.ok(historySrc.includes(".range(from, to)"));
  assert.equal(historySrc.includes("storage_path"), false);
  assert.equal(/getPublicUrl|createSignedUrl/.test(historySrc), false);

  const historyPageSrc = fs.readFileSync(
    path.join(repoRoot, "src/app/(app)/receipts/history/page.tsx"),
    "utf8",
  );
  assert.ok(historyPageSrc.includes("requireUser()"));
  assert.ok(historyPageSrc.includes("getReceiptHistoryPage(user.id, currentPage)"));

  const historyListSrc = fs.readFileSync(
    path.join(repoRoot, "src/components/receipts/receipt-history-list.tsx"),
    "utf8",
  );
  assert.ok(historyListSrc.includes("/receipts/history?page="));
  assert.ok(historyListSrc.includes("ReceiptPreviewDialog"));
  assert.ok(historyListSrc.includes("ReceiptDeleteDialog"));
});

// X. Short-lived signed preview URL + ownership enforcement
test("X. Signed preview enforces ownership and uses short 60s expiry without public URLs", async () => {
  assert.equal(RECEIPT_SIGNED_PREVIEW_TTL_SECONDS, 60);
  const { adapter, receiptsTable, calls } = createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: "tx-1",
    storagePath,
    extractionStatus: "confirmed",
  });

  const ownerRes = await getReceiptPreviewUrlForUser(USER_A, RECEIPT_1, adapter);
  assert.equal(ownerRes.ok, true);
  assert.equal(ownerRes.expiresInSeconds, 60);
  assert.ok(ownerRes.signedUrl.includes(storagePath));
  assert.equal(calls.createSignedPreviewUrl, 1);

  const foreignRes = await getReceiptPreviewUrlForUser(USER_B, RECEIPT_1, adapter);
  assert.equal(foreignRes.ok, false);
  assert.equal(calls.createSignedPreviewUrl, 1);

  const invalidRes = await getReceiptPreviewUrlForUser(
    USER_A,
    "not-a-uuid",
    adapter,
  );
  assert.equal(invalidRes.ok, false);
  assert.equal(calls.createSignedPreviewUrl, 1);
});

// Y. Preview expiry renewal
test("Y. Expired or refreshed preview requests issue a fresh short-lived signed URL each time", async () => {
  let tokenCounter = 0;
  const { adapter, receiptsTable } = createMockHarness({
    createSignedPreviewUrl: async (storagePath, expiresInSeconds) => {
      tokenCounter += 1;
      assert.equal(expiresInSeconds, 60);
      return {
        ok: true,
        signedUrl: `https://example.supabase.co/storage/v1/object/sign/receipts/${storagePath}?token=fresh-${tokenCounter}`,
      };
    },
  });
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: "tx-1",
    storagePath,
    extractionStatus: "confirmed",
  });

  const first = await getReceiptPreviewUrlForUser(USER_A, RECEIPT_1, adapter);
  const second = await getReceiptPreviewUrlForUser(USER_A, RECEIPT_1, adapter);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(first.expiresInSeconds, 60);
  assert.equal(second.expiresInSeconds, 60);
  assert.notEqual(first.signedUrl, second.signedUrl);
  assert.equal(tokenCounter, 2);

  const previewDialogSrc = fs.readFileSync(
    path.join(repoRoot, "src/components/receipts/receipt-preview-dialog.tsx"),
    "utf8",
  );
  assert.ok(previewDialogSrc.includes("Refresh preview"));
  assert.ok(previewDialogSrc.includes("getReceiptPreviewUrlAction"));
  assert.equal(/getPublicUrl|localStorage|sessionStorage/.test(previewDialogSrc), false);
});

// Z. Unauthorized deletion
test("Z. Unauthorized or malformed deletion attempts are rejected without removing metadata or storage", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable, calls } =
    createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  storageObjects.add(storagePath);
  receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: "tx-1",
    storagePath,
    extractionStatus: "confirmed",
  });

  const denied = await deleteReceiptForUser(USER_B, RECEIPT_1, adapter);
  assert.equal(denied.ok, false);
  assert.equal(receiptsTable.has(RECEIPT_1), true);
  assert.equal(storageObjects.has(storagePath), true);
  assert.equal(calls.removeStorageObject, 0);

  const invalid = await deleteReceiptForUser(USER_A, "not-a-uuid", adapter);
  assert.equal(invalid.ok, false);
  assert.equal(receiptsTable.has(RECEIPT_1), true);
  assert.equal(storageObjects.has(storagePath), true);
  assert.equal(transactionsTable.size, 0);
});

// AA. Deletion preserves linked transaction
test("AA. Owner receipt deletion removes storage and metadata while preserving the linked transaction", async () => {
  const { adapter, storageObjects, receiptsTable, transactionsTable } =
    createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  const linkedTxId = "77777777-7777-4777-8777-777777777777";
  storageObjects.add(storagePath);
  transactionsTable.set(linkedTxId, {
    id: linkedTxId,
    userId: USER_A,
    amount: "250.00",
  });
  receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: linkedTxId,
    storagePath,
    extractionStatus: "confirmed",
  });

  const deleted = await deleteReceiptForUser(USER_A, RECEIPT_1, adapter);
  assert.equal(deleted.ok, true);
  assert.equal(deleted.receiptId, RECEIPT_1);
  assert.equal(deleted.transactionPreserved, true);
  assert.equal(storageObjects.has(storagePath), false);
  assert.equal(receiptsTable.has(RECEIPT_1), false);
  assert.equal(transactionsTable.has(linkedTxId), true);
});

// AB. Idempotent missing-object deletion + path ownership isolation
test("AB. Missing storage object deletion is idempotent and tampered storage paths are rejected", async () => {
  const { adapter, storageObjects, receiptsTable } = createMockHarness();
  const storagePath = `${USER_A}/${RECEIPT_1}/receipt.png`;
  receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: null,
    storagePath,
    extractionStatus: "pending",
  });

  const idempotent = await deleteReceiptForUser(USER_A, RECEIPT_1, adapter);
  assert.equal(idempotent.ok, true);
  assert.equal(idempotent.transactionPreserved, false);
  assert.equal(receiptsTable.has(RECEIPT_1), false);

  const tamperedPath = `${USER_B}/${RECEIPT_1}/receipt.png`;
  storageObjects.add(tamperedPath);
  receiptsTable.set(RECEIPT_1, {
    id: RECEIPT_1,
    userId: USER_A,
    transactionId: null,
    storagePath: tamperedPath,
    extractionStatus: "pending",
  });
  const rejected = await deleteReceiptForUser(USER_A, RECEIPT_1, adapter);
  assert.equal(rejected.ok, false);
  assert.match(rejected.error, /ownership verification/i);
  assert.equal(storageObjects.has(tamperedPath), true);
  assert.equal(receiptsTable.has(RECEIPT_1), true);

  assert.equal(
    isValidOwnerStoragePath({ storagePath, userId: USER_B, receiptId: RECEIPT_1 }),
    false,
  );
});

// AC. Sanitization / raw OCR never persisted
test("AC. Raw OCR text and sensitive credentials are stripped or masked before receipt persistence", () => {
  const sanitized = coerceSanitizedSummary({
    merchantName: "Store OTP: 482910",
    amount: 250,
    amountPaise: 25000,
    currency: "INR",
    transactionDate: "2026-12-18",
    transactionTime: "14:30",
    paymentMethodHint: "Google Pay",
    transactionReference: "A/C 123456789012",
    transactionType: "expense",
    confidence: {
      merchant: 0.9,
      amount: 0.95,
      date: 0.9,
      time: 0.9,
      paymentMethod: 0.95,
      reference: 0.9,
      transactionType: 0.9,
    },
    warnings: ["OTP: 991122 detected", "CVV 987 masked"],
    rawText: "FULL RAW OCR DUMP",
    cardNumber: "4111111111111111",
  });
  assert.ok(sanitized);
  assert.equal("rawText" in sanitized, false);
  assert.equal("cardNumber" in sanitized, false);
  assert.equal(sanitized.merchantName.includes("482910"), false);
  assert.equal(sanitized.warnings[0].includes("991122"), false);
  assert.equal(sanitized.warnings[1].includes("987"), false);
  assert.equal(sanitized.transactionReference.includes("123456789012"), false);
  assert.equal(JSON.stringify(sanitized).includes("FULL RAW OCR DUMP"), false);
  assert.equal(JSON.stringify(sanitized).includes("4111111111111111"), false);

  // Malformed/incomplete summary is dropped rather than persisted loosely.
  assert.equal(coerceSanitizedSummary(null), null);
  assert.equal(
    coerceSanitizedSummary({ merchantName: "x" }),
    null,
  );
});

// AD. Zero service_role, getPublicUrl, browser storage, and UI persistence wiring
test("AD. Persistence code avoids service_role/public URLs/browser storage and UI invokes explicit Save Transaction flow", () => {
  const codeFiles = [
    "src/lib/receipts/persistence-schema.ts",
    "src/lib/receipts/persistence-service.ts",
    "src/lib/receipts/supabase-adapter.ts",
    "src/lib/receipts/browser-upload.ts",
    "src/lib/receipts/history-queries.ts",
    "src/app/actions/receipt-persistence.ts",
    "src/components/receipts/receipt-save-button.tsx",
    "src/components/receipts/receipt-save-progress.tsx",
    "src/components/receipts/receipt-preview-dialog.tsx",
    "src/components/receipts/receipt-delete-dialog.tsx",
    "src/components/receipts/receipt-history-card.tsx",
    "src/components/receipts/receipt-history-list.tsx",
    "src/components/receipts/receipt-scanner-view.tsx",
    "src/components/receipts/receipt-final-review.tsx",
    "src/app/(app)/receipts/history/page.tsx",
    "src/app/(app)/receipts/history/loading.tsx",
  ];

  for (const rel of codeFiles) {
    const src = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    assert.equal(/service_role/i.test(src), false, `Found service_role in ${rel}`);
    assert.equal(/getPublicUrl/i.test(src), false, `Found getPublicUrl in ${rel}`);
    assert.equal(
      /localStorage|sessionStorage/.test(src),
      false,
      `Found browser storage in ${rel}`,
    );
  }

  const browserUploadSrc = fs.readFileSync(
    path.join(repoRoot, "src/lib/receipts/browser-upload.ts"),
    "utf8",
  );
  assert.ok(browserUploadSrc.includes("uploadToSignedUrl"));
  assert.ok(browserUploadSrc.includes("upsert: false"));

  const adapterSrc = fs.readFileSync(
    path.join(repoRoot, "src/lib/receipts/supabase-adapter.ts"),
    "utf8",
  );
  assert.ok(adapterSrc.includes("fetchDuplicateCandidateRows"));
  assert.match(
    adapterSrc,
    /detectReceiptDuplicatesForUser\(userId, input, \{[\s\S]*fetchCandidates:\s*fetchDuplicateCandidateRows/,
  );

  const scannerSrc = fs.readFileSync(
    path.join(repoRoot, "src/components/receipts/receipt-scanner-view.tsx"),
    "utf8",
  );
  assert.ok(scannerSrc.includes("prepareReceiptUploadAction"));
  assert.ok(scannerSrc.includes("completeReceiptTransactionAction"));
  assert.ok(scannerSrc.includes("uploadReceiptImageToSignedUrl"));
  assert.ok(scannerSrc.includes("handleSaveTransaction"));
  assert.ok(scannerSrc.includes("sanitizeExtractedSummary"));
  assert.equal(scannerSrc.includes("No transaction was saved"), false);
  assert.equal(scannerSrc.includes("Confirm Review"), false);

  const finalReviewSrc = fs.readFileSync(
    path.join(repoRoot, "src/components/receipts/receipt-final-review.tsx"),
    "utf8",
  );
  assert.ok(finalReviewSrc.includes("ReceiptSaveButton"));
  assert.ok(finalReviewSrc.includes("ReceiptSaveProgress"));
  assert.ok(finalReviewSrc.includes("Save Transaction"));
  assert.ok(finalReviewSrc.includes("/receipts/history"));
  assert.equal(finalReviewSrc.includes("No database"), false);
  assert.equal(finalReviewSrc.includes("Review confirmed locally"), false);
  assert.equal(finalReviewSrc.includes("Confirm Review"), false);
});

// AE. Migration 016 security properties
test("AE. Migration 016 defines an atomic, owner-verified SECURITY INVOKER RPC restricted to authenticated users", () => {
  const sql = fs.readFileSync(
    path.join(repoRoot, "supabase/migrations/016_confirm_receipt_transaction.sql"),
    "utf8",
  );
  assert.match(sql, /create or replace function public\.confirm_receipt_transaction/i);
  assert.match(sql, /security invoker/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /auth\.uid\(\)/i);
  assert.match(sql, /for update/i);
  assert.match(sql, /where r\.id = p_receipt_id\s+and r\.user_id = v_user_id/i);
  assert.match(sql, /v_receipt\.transaction_id is not null/i);
  assert.match(sql, /from public\.categories c/i);
  assert.match(sql, /c\.user_id = v_user_id/i);
  assert.match(sql, /c\.transaction_type = p_transaction_type/i);
  assert.match(sql, /from public\.payment_methods pm/i);
  assert.match(sql, /pm\.user_id = v_user_id/i);
  assert.match(sql, /insert into public\.transactions/i);
  assert.match(sql, /'screenshot'/i);
  assert.match(
    sql,
    /update public\.receipts as r\s+set\s+transaction_id = v_tx_id,\s+extraction_status = 'confirmed',\s+extracted_data = coalesce\(p_extracted_data, r\.extracted_data\)\s+where r\.id = v_receipt\.id\s+and r\.user_id = v_user_id\s+and r\.transaction_id is null;/i,
  );
  assert.match(sql, /transaction_id = v_tx_id/i);
  assert.match(sql, /extraction_status = 'confirmed'/i);
  assert.equal(/update public\.receipts\s+set/i.test(sql), false);
  assert.equal(/where id = v_receipt\.id/i.test(sql), false);
  assert.equal(/and transaction_id is null/i.test(sql), false);
  assert.match(sql, /receipts_transaction_same_owner_fk/);
  assert.match(
    sql,
    /revoke all on function public\.confirm_receipt_transaction[\s\S]*from public, anon, service_role/i,
  );
  assert.match(
    sql,
    /grant execute on function public\.confirm_receipt_transaction[\s\S]*to authenticated/i,
  );
  assert.equal(/security definer/i.test(sql), false);
  assert.equal(/grant execute[\s\S]*to (?:public|anon)\b/i.test(sql), false);
});

let passed = 0;
for (const entry of tests) {
  await entry.fn();
  passed += 1;
  console.log(`PASS ${entry.name}`);
}
console.log(JSON.stringify({ passedTests: passed, totalScenarios: 31 }));
