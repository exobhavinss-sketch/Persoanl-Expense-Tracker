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
  computeMerchantSimilarity,
  normalizeMerchantName,
  normalizeTransactionReference,
} = await import(
  pathToFileURL(
    path.join(repoRoot, "src/lib/receipts/duplicate-detection/normalization.ts"),
  ).href
);
const {
  detectReceiptDuplicatesForUser,
  evaluateDuplicateCandidates,
} = await import(
  pathToFileURL(
    path.join(repoRoot, "src/lib/receipts/duplicate-detection/matching.ts"),
  ).href
);

function makeRow(overrides = {}) {
  return {
    id: "tx-default",
    merchantName: "DMart",
    amountPaise: 47250,
    transactionDate: "2026-12-18",
    transactionType: "expense",
    transactionReference: null,
    ...overrides,
  };
}

function makeInput(overrides = {}) {
  return {
    merchantName: "DMart",
    amountPaise: 47250,
    transactionDate: "2026-12-18",
    transactionReference: null,
    transactionType: "expense",
    ...overrides,
  };
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// A. Exact UPI reference match
test("A. Exact UPI reference match produces HIGH confidence duplicate even with formatting prefix", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({
      merchantName: "McDonald's",
      amountPaise: 25000,
      transactionReference: "UPI Transaction ID: upi-123456789012",
    }),
    [
      makeRow({
        id: "tx-upi",
        merchantName: "McDonalds",
        amountPaise: 25000,
        transactionReference: "123456789012",
      }),
    ],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "HIGH");
  assert.equal(res.matches.length, 1);
  assert.ok(
    res.matches[0].matchReasons.includes("Exact transaction reference match"),
  );
});

// B. Exact UTR match
test("B. Exact UTR reference match produces HIGH confidence duplicate", () => {
  assert.equal(
    normalizeTransactionReference("UTR No: HDFC9876543210"),
    "hdfc9876543210",
  );
  const res = evaluateDuplicateCandidates(
    makeInput({
      merchantName: "Indigo Airlines",
      amountPaise: 450000,
      transactionDate: "2026-12-19",
      transactionReference: "UTR: HDFC9876543210",
    }),
    [
      makeRow({
        id: "tx-utr",
        merchantName: "InterGlobe Aviation",
        amountPaise: 450000,
        transactionDate: "2026-12-18",
        transactionReference: "hdfc9876543210",
      }),
    ],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "HIGH");
  assert.equal(res.matches[0].transactionId, "tx-utr");
});

// C. Exact merchant + amount + date match
test("C. Exact merchant + amount + date match produces HIGH confidence", () => {
  const res = evaluateDuplicateCandidates(makeInput(), [makeRow({ id: "tx-c" })]);
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "HIGH");
  assert.equal(res.matches[0].classification, "HIGH");
});

// D. Amount + date with uncertain merchant
test("D. Exact amount + date with uncertain merchant classifies as MEDIUM", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ merchantName: "Super Store Bakery" }),
    [makeRow({ id: "tx-d", merchantName: "Super" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "MEDIUM");
});

// E. Same merchant and amount with one-day date difference
test("E. Same merchant and amount within +-1 day classifies as MEDIUM", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ transactionDate: "2026-12-19" }),
    [makeRow({ id: "tx-e", transactionDate: "2026-12-18" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "MEDIUM");
  assert.ok(
    res.matches[0].matchReasons.some((r) => /within 1 day/i.test(r)),
  );
});

// F. Same merchant and date but different amount
test("F. Same merchant and date with different amount is NONE (never duplicate)", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ amountPaise: 51000 }),
    [makeRow({ id: "tx-f", amountPaise: 47250 })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "NONE");
  assert.equal(res.matches.length, 0);
});

// G. Same amount and date but different merchant
test("G. Same amount and date with clearly different merchant stays LOW (never HIGH/MEDIUM)", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ merchantName: "Apollo Pharmacy" }),
    [makeRow({ id: "tx-g", merchantName: "DMart" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "LOW");
  assert.equal(res.matches[0].classification, "LOW");
});

// H. Two purchases with different references
test("H. Two purchases at same merchant, amount, and date with distinct references downgrade to LOW", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ transactionReference: "999888777666" }),
    [
      makeRow({
        id: "tx-h",
        transactionReference: "111222333444",
      }),
    ],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "LOW");
  assert.equal(res.matches[0].referenceConflict, true);
});

// I. Missing reference
test("I. Missing reference falls back safely to amount + date + merchant", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ transactionReference: null }),
    [makeRow({ id: "tx-i", transactionReference: "123456789012" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "HIGH");
});

// J. Missing merchant
test("J. Missing merchant with matching amount + date classifies as MEDIUM", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ merchantName: null }),
    [makeRow({ id: "tx-j", merchantName: "Reliance Fresh" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "MEDIUM");
});

// K. Missing amount (without reference)
test("K. Missing amount without explicit reference returns insufficient_data", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ amountPaise: null, transactionReference: null }),
    [makeRow()],
  );
  assert.equal(res.status, "insufficient_data");
});

// L. Missing date (without reference)
test("L. Missing date without explicit reference returns insufficient_data", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ transactionDate: null, transactionReference: null }),
    [makeRow()],
  );
  assert.equal(res.status, "insufficient_data");
});

// M. Different transaction types
test("M. Expense never falsely matches Income on identical merchant, amount, and date", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ transactionType: "expense" }),
    [makeRow({ id: "tx-m", transactionType: "income" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "NONE");
  assert.equal(res.matches.length, 0);
});

// N. Conflicting references warning
test("N. Conflicting references produce warning explaining reference mismatch", () => {
  const res = evaluateDuplicateCandidates(
    makeInput({ transactionReference: "222333444555" }),
    [makeRow({ id: "tx-n", transactionReference: "888777666555" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "LOW");
  assert.ok(
    res.warnings.some((w) => /different transaction reference/i.test(w)),
  );
});

// O. Similar merchant names
test("O. Similar merchant names with matching amount and date classify cleanly as MEDIUM", () => {
  assert.ok(computeMerchantSimilarity("Reliance Fresh", "Reliance Freshh") >= 0.85);
  const res = evaluateDuplicateCandidates(
    makeInput({ merchantName: "Reliance Freshh" }),
    [makeRow({ id: "tx-o", merchantName: "Reliance Fresh" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "MEDIUM");
});

// P. Unicode merchant normalization
test("P. Unicode NFKD merchant names (e.g. Café vs Cafe) normalize identically", () => {
  assert.equal(normalizeMerchantName("ℂ𝕒𝕗é Day"), "cafe day");
  const res = evaluateDuplicateCandidates(
    makeInput({ merchantName: "ℂ𝕒𝕗é Coffee Day" }),
    [makeRow({ id: "tx-p", merchantName: "Cafe Coffee Day" })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "HIGH");
});

// Q. Merchant punctuation normalization
test("Q. Merchant punctuation & conservative legal suffixes normalize cleanly (D-Mart vs DMART Pvt Ltd)", () => {
  assert.equal(
    computeMerchantSimilarity("D-Mart", "DMART Pvt. Ltd."),
    1,
  );
  const res = evaluateDuplicateCandidates(
    makeInput({ merchantName: "D-Mart" }),
    [makeRow({ id: "tx-q", merchantName: "DMART Pvt. Ltd." })],
  );
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "HIGH");
});

// R. Multiple ranked candidates
test("R. Multiple matching candidates rank strictly HIGH > MEDIUM > LOW", () => {
  const res = evaluateDuplicateCandidates(makeInput(), [
    makeRow({ id: "tx-low", merchantName: "Apollo Pharmacy" }),
    makeRow({ id: "tx-med", merchantName: "DMartt" }),
    makeRow({ id: "tx-high", merchantName: "DMart" }),
  ]);
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "HIGH");
  assert.deepEqual(
    res.matches.map((m) => m.transactionId),
    ["tx-high", "tx-med", "tx-low"],
  );
});

// S. Duplicate candidate deduplication
test("S. Identical candidate transactionId appearing multiple times is deduplicated", () => {
  const dup = makeRow({ id: "tx-same" });
  const res = evaluateDuplicateCandidates(makeInput(), [dup, dup]);
  assert.equal(res.matches.length, 1);
  assert.equal(res.searchMetadata.checkedCandidateCount, 1);
});

// T. No matching transaction
test("T. Unrelated history returns status checked and classification NONE", () => {
  const res = evaluateDuplicateCandidates(makeInput(), [
    makeRow({
      id: "tx-old",
      merchantName: "Zomato",
      amountPaise: 19900,
      transactionDate: "2026-10-01",
    }),
  ]);
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "NONE");
  assert.equal(res.matches.length, 0);
});

// U. Query candidate limit reporting
test("U. Candidate limit flag emits explicit incomplete-coverage warning", () => {
  const res = evaluateDuplicateCandidates(makeInput(), [], {
    candidateLimitReached: true,
  });
  assert.equal(res.status, "checked");
  assert.equal(res.searchMetadata.candidateLimitReached, true);
  assert.ok(
    res.warnings.some((w) => /candidate limit/i.test(w)),
  );
});

// V. Cross-user isolation
test("V. Scoped candidate lookup receives only server-verified userId and ignores other users' data", async () => {
  const ownerA = "user-a-uuid";
  const ownerB = "user-b-uuid";
  const dbRowsByUser = new Map([
    [ownerA, []],
    [ownerB, [makeRow({ id: "tx-secret-b", merchantName: "DMart" })]],
  ]);

  const res = await detectReceiptDuplicatesForUser(ownerA, makeInput(), {
    fetchCandidates: async (uid) => ({
      ok: true,
      candidates: dbRowsByUser.get(uid) ?? [],
      candidateLimitReached: false,
    }),
  });
  assert.equal(res.status, "checked");
  assert.equal(res.classification, "NONE");
  assert.equal(res.matches.length, 0);
});

// W. Unauthenticated request
test("W. Unauthenticated session returns status error and never classifies as NONE", async () => {
  const res = await detectReceiptDuplicatesForUser(null, makeInput(), {
    fetchCandidates: async () => {
      throw new Error("Should not query DB when unauthenticated");
    },
  });
  assert.equal(res.status, "error");
});

// X. Database error handling
test("X. Database query failure returns status error rather than false NONE", async () => {
  const res = await detectReceiptDuplicatesForUser("user-a", makeInput(), {
    fetchCandidates: async () => ({
      ok: false,
      error: "Duplicate checking could not be completed. Please retry.",
    }),
  });
  assert.equal(res.status, "error");
  assert.ok(res.warnings[0].includes("Duplicate checking could not be completed"));
});

// Y. Insufficient data handling via API wrapper
test("Y. Empty receipt details return insufficient_data without calling database fetcher", async () => {
  let called = false;
  const res = await detectReceiptDuplicatesForUser(
    "user-a",
    makeInput({
      merchantName: null,
      amountPaise: null,
      transactionDate: null,
      transactionReference: null,
    }),
    {
      fetchCandidates: async () => {
        called = true;
        return { ok: true, candidates: [], candidateLimitReached: false };
      },
    },
  );
  assert.equal(called, false);
  assert.equal(res.status, "insufficient_data");
});

// Z. Repeated requests, security hygiene, and zero DB write checks
test("Z. Security audit: duplicate detection files contain zero DB writes, service-role usage, or storage mutations", () => {
  const inspectedFiles = [
    "src/app/actions/receipt-duplicates.ts",
    "src/lib/receipts/duplicate-detection/types.ts",
    "src/lib/receipts/duplicate-detection/normalization.ts",
    "src/lib/receipts/duplicate-detection/matching.ts",
    "src/lib/receipts/duplicate-detection/queries.ts",
    "src/lib/receipts/duplicate-detection/index.ts",
    "src/components/receipts/receipt-duplicate-warning.tsx",
  ];
  const forbidden = [
    /\.insert\s*\(/,
    /\.update\s*\(/,
    /\.delete\s*\(/,
    /\.upsert\s*\(/,
    /\.storage\b/,
    /service_role/i,
    /SUPABASE_SECRET/i,
    /createTransactionAction/,
  ];

  for (const rel of inspectedFiles) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const pattern of forbidden) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden pattern ${pattern} matched in ${rel}`,
      );
    }
  }
});

let passed = 0;
for (const entry of tests) {
  await entry.fn();
  passed += 1;
}
console.log(JSON.stringify({ passedTests: passed }));
