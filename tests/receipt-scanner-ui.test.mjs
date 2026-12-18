import assert from "node:assert/strict";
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

const { getSafeNextPath, isProtectedPath } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/auth/routes.ts")).href
);
const {
  buildScannerNotices,
  formatFileSizeLabel,
  formatTransactionTypeLabel,
  getConfidenceMeta,
  getStageDisplayLabel,
} = await import(
  pathToFileURL(path.join(repoRoot, "src/components/receipts/scanner-helpers.ts")).href
);
const { parseReceiptText } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/receipts/parser.ts")).href
);

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

check("Route /receipts is protected and accepted by open-redirect validator", () => {
  assert.equal(isProtectedPath("/receipts"), true);
  assert.equal(isProtectedPath("/receipts/test"), true);
  assert.equal(getSafeNextPath("/receipts"), "/receipts");
  assert.equal(getSafeNextPath("https://evil.com/receipts"), "/dashboard");
});

check("formatFileSizeLabel formats B, KB, and MB accurately", () => {
  assert.equal(formatFileSizeLabel(0), "0 B");
  assert.equal(formatFileSizeLabel(512), "512 B");
  assert.equal(formatFileSizeLabel(2048), "2.0 KB");
  assert.equal(formatFileSizeLabel(2 * 1024 * 1024), "2.00 MB");
});

check("Confidence tiers map deterministically without claiming guarantee", () => {
  assert.equal(getConfidenceMeta(0.95).tier, "high");
  assert.equal(getConfidenceMeta(0.75).tier, "medium");
  assert.equal(getConfidenceMeta(0.4).tier, "low");
  assert.equal(getConfidenceMeta(0).tier, "missing");
});

check("Stage display labels cover all OCR and extraction stages cleanly", () => {
  assert.equal(getStageDisplayLabel("preprocessing"), "Preparing image");
  assert.equal(getStageDisplayLabel("initializing_worker"), "Loading OCR engine");
  assert.equal(getStageDisplayLabel("recognizing"), "Recognizing text");
  assert.equal(getStageDisplayLabel("extracting"), "Extracting transaction details");
  assert.equal(getStageDisplayLabel("completed"), "Processing complete");
  assert.equal(formatTransactionTypeLabel("expense"), "Expense");
  assert.equal(formatTransactionTypeLabel("unknown"), "Not detected");
});

check("Scanner notices report missing fields and ambiguity without duplication", () => {
  const emptyParsed = parseReceiptText("thank you visit again");
  const notices = buildScannerNotices(emptyParsed);
  assert.ok(notices.includes("Amount could not be identified."));
  assert.ok(notices.includes("Transaction date could not be detected."));
  assert.ok(notices.includes("Merchant could not be identified."));
  assert.ok(notices.includes("Payment method could not be determined."));
  assert.ok(notices.includes("Transaction reference not found."));

  const ambiguousParsed = parseReceiptText(`
    Paid to Cafe Test
    18/12/2026
    Total Amount: ₹250.00
    Grand Total: ₹310.00
  `);
  const ambNotices = buildScannerNotices(ambiguousParsed);
  assert.equal(ambiguousParsed.amountPaise, null);
  assert.ok(ambiguousParsed.candidates.amounts.length >= 2);
  assert.ok(ambNotices.some((n) => /multiple plausible final amounts/i.test(n)));
});

console.log(JSON.stringify({ passedTests: passed }));
