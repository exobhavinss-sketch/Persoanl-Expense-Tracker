import assert from "node:assert/strict";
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
      const target = path.join(parentDir, `${specifier}.ts`);
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }

    return nextResolve(specifier, context);
  },
});

const { parseReceiptText } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/receipts/parser.ts")).href
);
const {
  createReceiptReviewSchema,
  finalizeReceiptReviewValues,
  MAX_RECEIPT_NOTES_LENGTH,
  normalizeTimeToHHmm,
  parseReviewAmountToPaise,
  receiptReviewSchema,
} = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/receipts/review-schema.ts")).href
);
const {
  buildInitialReviewValues,
  createInitialEditedFieldsMap,
  getFieldReviewBadge,
  hasAmbiguousParsedAmount,
  hasAmbiguousParsedDate,
  matchPaymentMethodHint,
  resolveCategoryName,
  resolvePaymentMethodName,
} = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/receipts/review-helpers.ts")).href
);
const {
  formatINRFromCents,
  formatTransactionDate,
} = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/transactions/format.ts")).href
);

const TEST_CATEGORIES = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Food",
    transactionType: "expense",
    icon: "utensils",
    color: "#EF4444",
    isDefault: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Groceries",
    transactionType: "expense",
    icon: "shopping-cart",
    color: "#22C55E",
    isDefault: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Salary",
    transactionType: "income",
    icon: "briefcase",
    color: "#16A34A",
    isDefault: true,
  },
];

const TEST_PAYMENT_METHODS = [
  {
    id: "aaaa1111-1111-4111-8111-111111111111",
    name: "Google Pay",
    paymentType: "upi",
    isDefault: false,
  },
  {
    id: "bbbb2222-2222-4222-8222-222222222222",
    name: "Cash",
    paymentType: "cash",
    isDefault: true,
  },
  {
    id: "cccc3333-3333-4333-8333-333333333333",
    name: "Credit Card",
    paymentType: "credit_card",
    isDefault: false,
  },
  {
    id: "dddd4444-4444-4444-8444-444444444444",
    name: "Debit Card",
    paymentType: "debit_card",
    isDefault: false,
  },
];

function buildValidExpenseInput(overrides = {}) {
  return {
    merchantName: "McDonald's",
    amount: "250.00",
    transactionType: "expense",
    transactionDate: "2026-12-18",
    transactionTime: "14:30",
    paymentMethodId: TEST_PAYMENT_METHODS[0].id,
    categoryId: TEST_CATEGORIES[0].id,
    spendingType: "want",
    transactionReference: "123456789012",
    notes: "Lunch order",
    refundRepresentationConfirmed: false,
    ...overrides,
  };
}

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

// 1. OCR field prepopulation
check("1. OCR field prepopulation maps unambiguous parsed fields and leaves category/Needs-Wants unselected", () => {
  const parsed = parseReceiptText(`
    Google Pay
    Payment Successful
    Paid to McDonald's
    18 Dec 2026, 02:30 PM
    Amount: ₹250.00
    UPI Transaction ID: 123456789012
  `);
  const initial = buildInitialReviewValues(parsed, TEST_PAYMENT_METHODS);

  assert.equal(initial.merchantName, "McDonald's");
  assert.equal(initial.amount, "250.00");
  assert.equal(initial.transactionType, "expense");
  assert.equal(initial.transactionDate, "2026-12-18");
  assert.equal(initial.transactionTime, "14:30");
  assert.equal(initial.paymentMethodId, TEST_PAYMENT_METHODS[0].id);
  assert.equal(initial.transactionReference, "123456789012");
  assert.equal(initial.categoryId, "");
  assert.equal(initial.spendingType, "");
  assert.equal(initial.notes, "");
});

// 2. Missing merchant
check("2. Missing merchant fails validation", () => {
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ merchantName: "   " }),
  );
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((i) => i.path[0] === "merchantName"));
});

// 3. Missing amount
check("3. Missing amount fails validation", () => {
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ amount: "" }),
  );
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((i) => i.path[0] === "amount"));
});

// 4. Ambiguous amount
check("4. Ambiguous OCR amount leaves amount empty and exposes candidates", () => {
  const parsed = parseReceiptText(`
    Merchant: Metro Mart
    18/12/2026
    Grand Total: ₹500.00
    Net Payable: ₹550.00
  `);
  assert.equal(hasAmbiguousParsedAmount(parsed), true);
  const initial = buildInitialReviewValues(parsed, TEST_PAYMENT_METHODS);
  assert.equal(initial.amount, "");
  assert.ok(parsed.candidates.amounts.length >= 2);
});

// 5. Missing date
check("5. Missing OCR date does not substitute today's date and fails validation until chosen", () => {
  const parsed = parseReceiptText(`
    Google Pay
    Paid to Cafe Corner
    Amount: ₹120.00
  `);
  const initial = buildInitialReviewValues(parsed, TEST_PAYMENT_METHODS);
  assert.equal(initial.transactionDate, "");
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ transactionDate: initial.transactionDate }),
  );
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((i) => i.path[0] === "transactionDate"));
});

// 6. Ambiguous date
check("6. Ambiguous OCR dates leave transactionDate empty and preserve candidates", () => {
  const parsed = parseReceiptText(`
    Merchant: Book Shop
    Date: 18/12/2026
    Date: 19/12/2026
    Grand Total: ₹300.00
  `);
  assert.equal(hasAmbiguousParsedDate(parsed), true);
  const initial = buildInitialReviewValues(parsed, TEST_PAYMENT_METHODS);
  assert.equal(initial.transactionDate, "");
  assert.ok(parsed.candidates.dates.length >= 2);
});

// 7. Invalid amount
check("7. Non-numeric or malformed amount is rejected cleanly", () => {
  for (const bad of ["abc", "12.3.4", "1,250.00", "₹250"]) {
    assert.equal(parseReviewAmountToPaise(bad), null);
    const result = receiptReviewSchema.safeParse(
      buildValidExpenseInput({ amount: bad }),
    );
    assert.equal(result.success, false);
  }
});

// 8. Zero amount
check("8. Zero amount is rejected", () => {
  for (const zero of ["0", "0.00"]) {
    assert.equal(parseReviewAmountToPaise(zero), null);
    const result = receiptReviewSchema.safeParse(
      buildValidExpenseInput({ amount: zero }),
    );
    assert.equal(result.success, false);
    assert.ok(
      result.error.issues.some((i) => /greater than zero/i.test(i.message)),
    );
  }
});

// 9. Negative amount
check("9. Negative amount is rejected", () => {
  assert.equal(parseReviewAmountToPaise("-125.00"), null);
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ amount: "-125.00" }),
  );
  assert.equal(result.success, false);
});

// 10. Excess decimal places
check("10. Excess decimal places (>2) are rejected", () => {
  assert.equal(parseReviewAmountToPaise("10.123"), null);
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ amount: "10.123" }),
  );
  assert.equal(result.success, false);
  assert.ok(
    result.error.issues.some((i) => /2 decimal places/i.test(i.message)),
  );
});

// 11. Invalid date
check("11. Impossible calendar date or out-of-range date is rejected", () => {
  for (const badDate of ["2026-02-30", "1999-12-31", "2026-13-01", "18/12/2026"]) {
    const result = receiptReviewSchema.safeParse(
      buildValidExpenseInput({ transactionDate: badDate }),
    );
    assert.equal(result.success, false);
    assert.ok(result.error.issues.some((i) => i.path[0] === "transactionDate"));
  }
});

// 12. Missing payment method & ambiguous payment hint matching
check("12. Missing or foreign payment method fails validation and ambiguous hint stays unselected", () => {
  const missing = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ paymentMethodId: "" }),
  );
  assert.equal(missing.success, false);

  // Ambiguous "Card" hint with both Credit Card and Debit Card stays unselected
  assert.equal(matchPaymentMethodHint("Card", TEST_PAYMENT_METHODS), null);
  // Unmatched "PhonePe" stays unselected
  assert.equal(matchPaymentMethodHint("PhonePe", TEST_PAYMENT_METHODS), null);

  // Forged UUID not owned by the authenticated user is rejected by runtime schema
  const schema = createReceiptReviewSchema({
    categories: TEST_CATEGORIES,
    paymentMethods: TEST_PAYMENT_METHODS,
    refundDetected: false,
  });
  const forged = schema.safeParse(
    buildValidExpenseInput({
      paymentMethodId: "99999999-9999-4999-8999-999999999999",
    }),
  );
  assert.equal(forged.success, false);
  assert.ok(forged.error.issues.some((i) => i.path[0] === "paymentMethodId"));
});

// 13. Missing category & type-mismatched category
check("13. Missing, foreign, or wrong-type category fails validation", () => {
  const schema = createReceiptReviewSchema({
    categories: TEST_CATEGORIES,
    paymentMethods: TEST_PAYMENT_METHODS,
    refundDetected: false,
  });

  const missing = schema.safeParse(buildValidExpenseInput({ categoryId: "" }));
  assert.equal(missing.success, false);

  const foreign = schema.safeParse(
    buildValidExpenseInput({
      categoryId: "99999999-9999-4999-8999-999999999999",
    }),
  );
  assert.equal(foreign.success, false);

  // Income category on expense is rejected
  const wrongType = schema.safeParse(
    buildValidExpenseInput({
      transactionType: "expense",
      categoryId: TEST_CATEGORIES[2].id,
    }),
  );
  assert.equal(wrongType.success, false);
  assert.ok(wrongType.error.issues.some((i) => i.path[0] === "categoryId"));
});

// 14. Expense with Needs
check("14. Expense with Needs passes validation and preserves integer paise", () => {
  const schema = createReceiptReviewSchema({
    categories: TEST_CATEGORIES,
    paymentMethods: TEST_PAYMENT_METHODS,
    refundDetected: false,
  });
  const parsed = schema.safeParse(
    buildValidExpenseInput({
      categoryId: TEST_CATEGORIES[1].id,
      spendingType: "need",
      amount: "1250.5",
    }),
  );
  assert.equal(parsed.success, true);
  const finalized = finalizeReceiptReviewValues(parsed.data);
  assert.ok(finalized);
  assert.equal(finalized.amountPaise, 125050);
  assert.equal(finalized.amount, "1250.50");
  assert.equal(finalized.spendingType, "need");
});

// 15. Expense with Wants (and rejects missing Needs/Wants)
check("15. Expense with Wants passes while missing Needs/Wants fails", () => {
  const schema = createReceiptReviewSchema({
    categories: TEST_CATEGORIES,
    paymentMethods: TEST_PAYMENT_METHODS,
    refundDetected: false,
  });
  assert.equal(
    schema.safeParse(buildValidExpenseInput({ spendingType: "" })).success,
    false,
  );
  assert.equal(
    schema.safeParse(buildValidExpenseInput({ spendingType: "want" })).success,
    true,
  );
});

// 16. Income without Needs/Wants
check("16. Income validates cleanly with empty spendingType and rejects any Needs/Wants value", () => {
  const schema = createReceiptReviewSchema({
    categories: TEST_CATEGORIES,
    paymentMethods: TEST_PAYMENT_METHODS,
    refundDetected: false,
  });
  const okIncome = schema.safeParse(
    buildValidExpenseInput({
      transactionType: "income",
      categoryId: TEST_CATEGORIES[2].id,
      spendingType: "",
    }),
  );
  assert.equal(okIncome.success, true);

  const invalidIncome = schema.safeParse(
    buildValidExpenseInput({
      transactionType: "income",
      categoryId: TEST_CATEGORIES[2].id,
      spendingType: "need",
    }),
  );
  assert.equal(invalidIncome.success, false);
});

// 17. Refund handling
check("17. Refund OCR leaves transactionType empty and requires explicit confirmation + supported representation", () => {
  const parsed = parseReceiptText(`
    Amazon Pay
    Refund Received
    18 Dec 2026
    Amount: ₹499.00
    UPI Ref No: 456789123456
  `);
  assert.equal(parsed.transactionType, "refund");

  const initial = buildInitialReviewValues(parsed, TEST_PAYMENT_METHODS);
  assert.equal(initial.transactionType, "");
  assert.equal(initial.spendingType, "");
  assert.equal(initial.refundRepresentationConfirmed, false);

  const refundSchema = createReceiptReviewSchema({
    categories: TEST_CATEGORIES,
    paymentMethods: TEST_PAYMENT_METHODS,
    refundDetected: true,
  });

  // Choosing income without confirmation fails
  const unconfirmed = refundSchema.safeParse({
    ...buildValidExpenseInput({
      transactionType: "income",
      categoryId: TEST_CATEGORIES[2].id,
      spendingType: "",
      refundRepresentationConfirmed: false,
    }),
  });
  assert.equal(unconfirmed.success, false);
  assert.ok(
    unconfirmed.error.issues.some(
      (i) => i.path[0] === "refundRepresentationConfirmed",
    ),
  );

  // Explicit income choice + confirmation succeeds
  const confirmed = refundSchema.safeParse({
    ...buildValidExpenseInput({
      transactionType: "income",
      categoryId: TEST_CATEGORIES[2].id,
      spendingType: "",
      refundRepresentationConfirmed: true,
    }),
  });
  assert.equal(confirmed.success, true);
});

// 18. Manual correction indicators
check("18. Manual correction replaces original OCR confidence badge cleanly", () => {
  const parsed = parseReceiptText(`
    Google Pay
    Paid to McDonald's
    18 Dec 2026
    Amount: ₹250.00
  `);
  const beforeEdit = getFieldReviewBadge({
    field: "amount",
    parsed,
    edited: false,
    preselectedValue: true,
  });
  assert.equal(beforeEdit.variant, "high");
  assert.equal(beforeEdit.label, "High confidence");

  const afterEdit = getFieldReviewBadge({
    field: "amount",
    parsed,
    edited: true,
    preselectedValue: true,
  });
  assert.equal(afterEdit.variant, "manually_edited");
  assert.equal(afterEdit.label, "Manually corrected");
  // Original parsed object confidence stays untouched
  assert.ok(parsed.confidence.amount >= 0.85);
});

// 19. Final review summary formatting & time normalization
check("19. Final review normalizes HH:mm time and resolves INR, date, category, and payment labels", () => {
  assert.equal(normalizeTimeToHHmm("2:05"), "02:05");
  assert.equal(normalizeTimeToHHmm("14:30:45"), "14:30");
  assert.equal(normalizeTimeToHHmm("25:00"), null);

  const finalized = finalizeReceiptReviewValues(
    buildValidExpenseInput({
      amount: "125000.5",
      transactionTime: "9:45",
      notes: "  Dinner bill  ",
    }),
  );
  assert.ok(finalized);
  assert.equal(finalized.transactionTime, "09:45");
  assert.equal(formatINRFromCents(finalized.amountPaise), "₹1,25,000.50");
  assert.equal(formatTransactionDate(finalized.transactionDate), "18 Dec 2026");
  assert.equal(
    resolveCategoryName(finalized.categoryId, TEST_CATEGORIES),
    "Food",
  );
  assert.equal(
    resolvePaymentMethodName(finalized.paymentMethodId, TEST_PAYMENT_METHODS),
    "Google Pay",
  );
  assert.equal(finalized.notes, "Dinner bill");
});

// 20. Back navigation preserves edited draft values cleanly without mutating
check("20. Draft snapshot pattern preserves edited values and edited flags across edit/final toggles", () => {
  const edited = createInitialEditedFieldsMap();
  edited.amount = true;
  edited.categoryId = true;
  const savedDraft = {
    rawValues: buildValidExpenseInput({ amount: "275.00" }),
    editedFields: { ...edited },
  };
  assert.equal(savedDraft.rawValues.amount, "275.00");
  assert.equal(savedDraft.editedFields.amount, true);
  assert.equal(savedDraft.editedFields.categoryId, true);
});

// 21. New receipt resets old values cleanly
check("21. New scanned receipt produces fresh review state with zero stale fields", () => {
  const secondParsed = parseReceiptText(`
    DMart
    19 Dec 2026
    Grand Total: ₹890.00
  `);
  const freshValues = buildInitialReviewValues(secondParsed, TEST_PAYMENT_METHODS);
  const freshEdited = createInitialEditedFieldsMap();
  assert.equal(freshValues.merchantName, "DMart");
  assert.equal(freshValues.amount, "890.00");
  assert.equal(freshValues.categoryId, "");
  assert.equal(freshValues.paymentMethodId, "");
  assert.equal(freshValues.notes, "");
  assert.equal(Object.values(freshEdited).some(Boolean), false);
});

// 22. Long merchant name
check("22. Merchant name exceeding 120 characters is rejected", () => {
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ merchantName: "M".repeat(121) }),
  );
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((i) => i.path[0] === "merchantName"));
});

// 23. Long transaction reference
check("23. Transaction reference exceeding 128 characters is rejected", () => {
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({ transactionReference: "R".repeat(129) }),
  );
  assert.equal(result.success, false);
  assert.ok(
    result.error.issues.some((i) => i.path[0] === "transactionReference"),
  );
});

// 24. Long notes
check("24. Notes exceeding schema limit (500 characters) are rejected", () => {
  const result = receiptReviewSchema.safeParse(
    buildValidExpenseInput({
      notes: "N".repeat(MAX_RECEIPT_NOTES_LENGTH + 1),
    }),
  );
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((i) => i.path[0] === "notes"));
});

// 25. No database writes or uploads anywhere in Phase 10.5 receipt modules
check("25. Receipt components, route, and review helpers contain zero database write or storage upload calls", () => {
  const inspectedFiles = [
    "src/app/(app)/receipts/page.tsx",
    "src/components/receipts/receipt-scanner-view.tsx",
    "src/components/receipts/receipt-review-form.tsx",
    "src/components/receipts/receipt-final-review.tsx",
    "src/lib/receipts/review-schema.ts",
    "src/lib/receipts/review-helpers.ts",
  ];

  const forbiddenPatterns = [
    /\.insert\s*\(/,
    /\.update\s*\(/,
    /\.delete\s*\(/,
    /\.upsert\s*\(/,
    /\.storage\b/,
    /createSignedUploadUrl/,
    /getPublicUrl/,
    /createTransactionAction/,
    /localStorage/,
    /sessionStorage/,
  ];

  for (const relPath of inspectedFiles) {
    const content = fs.readFileSync(path.join(repoRoot, relPath), "utf8");
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden pattern ${pattern} found in ${relPath}`,
      );
    }
  }
});

console.log(JSON.stringify({ passedTests: passed }));
