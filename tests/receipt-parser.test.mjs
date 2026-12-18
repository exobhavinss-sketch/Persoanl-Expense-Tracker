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

const {
  parseIndianAmountTokenToPaise,
  parseReceiptText,
  sanitizeExtractedSummary,
  sanitizeSensitiveText,
} = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/receipts/parser.ts")).href
);

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

// --- Core Examples 1-5 ---

check("Example 1: Google Pay screenshot extracts merchant, INR amount, date, 24h time, method, ref", () => {
  const res = parseReceiptText(`
    Google Pay
    Payment Successful
    Paid to McDonald's
    18 Dec 2026, 02:30 PM
    Amount: ₹250.00
    UPI Transaction ID: 123456789012
  `);
  assert.equal(res.merchantName, "McDonald's");
  assert.equal(res.amount, 250);
  assert.equal(res.amountPaise, 25000);
  assert.equal(res.currency, "INR");
  assert.equal(res.transactionDate, "2026-12-18");
  assert.equal(res.transactionTime, "14:30");
  assert.equal(res.paymentMethodHint, "Google Pay");
  assert.equal(res.transactionReference, "123456789012");
  assert.equal(res.transactionType, "expense");
});

check("Example 2: Printed grocery receipt prefers Grand Total over Subtotal/GST/Cash Received/Change", () => {
  const res = parseReceiptText(`
    DMart
    Invoice Date: 18/12/2026
    Subtotal: ₹450.00
    GST: ₹22.50
    Grand Total: ₹472.50
    Cash Received: ₹500.00
    Change: ₹27.50
  `);
  assert.equal(res.merchantName, "DMart");
  assert.equal(res.amount, 472.5);
  assert.equal(res.amountPaise, 47250);
  assert.equal(res.transactionDate, "2026-12-18");
  assert.equal(res.paymentMethodHint, "Cash");
  assert.equal(res.transactionType, "expense");
});

check("Example 3: PhonePe screenshot extracts Zomato, date, amount, UPI Ref No", () => {
  const res = parseReceiptText(`
    PhonePe
    Paid to Zomato
    18/12/2026
    ₹349.00
    UPI Ref No: 123456789012
  `);
  assert.equal(res.merchantName, "Zomato");
  assert.equal(res.amount, 349);
  assert.equal(res.transactionDate, "2026-12-18");
  assert.equal(res.paymentMethodHint, "PhonePe");
  assert.equal(res.transactionReference, "123456789012");
  assert.equal(res.transactionType, "expense");
});

check("Example 4: Pharmacy receipt handles Rs. 1,250.50, hyphen date, Debit Card", () => {
  const res = parseReceiptText(`
    Apollo Pharmacy
    Date: 18-12-2026
    Total Amount: Rs. 1,250.50
    Debit Card
  `);
  assert.equal(res.merchantName, "Apollo Pharmacy");
  assert.equal(res.amount, 1250.5);
  assert.equal(res.amountPaise, 125050);
  assert.equal(res.transactionDate, "2026-12-18");
  assert.equal(res.paymentMethodHint, "Debit Card");
});

check("Example 5: Duplicate identical final totals merge cleanly without false ambiguity", () => {
  const res = parseReceiptText(`
    Merchant: Test Store
    Subtotal: ₹100
    GST: ₹18
    Total: ₹118
    Amount Paid: ₹118
    Cash Received: ₹200
    Change: ₹82
  `);
  assert.equal(res.merchantName, "Test Store");
  assert.equal(res.amount, 118);
  assert.equal(res.amountPaise, 11800);
});

// --- Categories A-T Comprehensive Coverage ---

check("Category A & B: Restaurant & printed receipt with midnight/noon times and lakhs formatting", () => {
  const lunch = parseReceiptText(`
    Restaurant: Sagar Ratna
    Bill Date: 05 Dec 2026
    12:00 PM
    Subtotal: 1,000.00 INR
    Discount: 100.00 INR
    Net Payable: 1,25,000.00 INR
    Credit Card
  `);
  assert.equal(lunch.merchantName, "Sagar Ratna");
  assert.equal(lunch.amount, 125000);
  assert.equal(lunch.transactionDate, "2026-12-05");
  assert.equal(lunch.transactionTime, "12:00");
  assert.equal(lunch.paymentMethodHint, "Credit Card");

  const midnight = parseReceiptText(`
    Bill from Cloud Kitchen
    Dec 18, 2026 12:00 AM
    Paid Amount: ₹O,95O.5O
  `);
  assert.equal(midnight.transactionTime, "00:00");
  assert.equal(midnight.transactionDate, "2026-12-18");
  // OCR O->0 inside token: "0,950.50" invalid comma prefix -> test valid OCR O inside "1,25O.5O"
  assert.equal(parseIndianAmountTokenToPaise("1,25O.5O"), 125050);
  assert.equal(parseIndianAmountTokenToPaise("1O,OO,OOO.OO"), 100000000);
});

check("Category C & D & G & H: Paytm, Samsung Wallet, and groceries formats", () => {
  const paytm = parseReceiptText(`
    Paytm
    Payment Successful
    Paid to
    Reliance Fresh
    18.12.2026 09:15 AM
    Amount Debited: ₹845.25
    UTR: AXISCN987654321
  `);
  assert.equal(paytm.merchantName, "Reliance Fresh");
  assert.equal(paytm.paymentMethodHint, "Paytm");
  assert.equal(paytm.amount, 845.25);
  assert.equal(paytm.transactionDate, "2026-12-18");
  assert.equal(paytm.transactionTime, "09:15");
  assert.equal(paytm.transactionReference, "AXISCN987654321");

  const samsung = parseReceiptText(`
    Samsung Wallet
    Paid to Swiggy
    2026-12-18 21:05
    ₹599.00
    RRN: 635214897123
  `);
  assert.equal(samsung.paymentMethodHint, "Samsung Wallet");
  assert.equal(samsung.merchantName, "Swiggy");
  assert.equal(samsung.transactionTime, "21:05");
  assert.equal(samsung.transactionReference, "635214897123");
});

check("Category I: Bank transfer NEFT/IMPS/RTGS screenshot without mistaking app/bank header for merchant", () => {
  const neft = parseReceiptText(`
    NEFT Transfer
    Debited
    Payee: Urban Company
    Transaction Date: 18/12/2026
    Amount Debited: INR 1,499.00
    Bank Reference Number: HDFC2635200911
  `);
  assert.equal(neft.paymentMethodHint, "Bank Transfer");
  assert.equal(neft.merchantName, "Urban Company");
  assert.equal(neft.amount, 1499);
  assert.equal(neft.transactionReference, "HDFC2635200911");
  assert.equal(neft.transactionType, "expense");
});

check("Category J: Ambiguous conflicting final totals are NEVER silently selected", () => {
  const ambiguous = parseReceiptText(`
    Paid to Example Cafe
    Total Amount: ₹450.00
    Grand Total: ₹520.00
    Date: 18/12/2026
  `);
  assert.equal(ambiguous.amount, null);
  assert.equal(ambiguous.confidence.amount, 0);
  assert.ok(ambiguous.candidates.amounts.length >= 2);
  assert.ok(ambiguous.warnings.some((w) => /multiple plausible final amounts/i.test(w)));
});

check("Category K & O: Multiple dates prefer payment date; ambiguous DD/MM warns; impossible dates rejected", () => {
  const multiDate = parseReceiptText(`
    Store: Nature's Basket
    Delivery Date: 19/12/2026
    Transaction Date: 18/12/2026
    Total: ₹910.00
  `);
  assert.equal(multiDate.transactionDate, "2026-12-18");
  assert.equal(multiDate.candidates.dates.length, 2);

  const ambiguousDayMonth = parseReceiptText(`
    Store: Corner Store
    Date: 04/05/2026
    Total: ₹120.00
  `);
  assert.equal(ambiguousDayMonth.transactionDate, "2026-05-04"); // DD/MM/YYYY preference
  assert.ok(ambiguousDayMonth.confidence.date < 0.9);
  assert.ok(ambiguousDayMonth.warnings.some((w) => /DD\/MM\/YYYY/i.test(w)));

  const invalidDate = parseReceiptText(`
    Merchant: Test Shop
    Date: 31/02/2026
    Total: ₹100.00
  `);
  assert.equal(invalidDate.transactionDate, null);
  assert.equal(invalidDate.confidence.date, 0);
  assert.ok(invalidDate.warnings.some((w) => /not a valid calendar date/i.test(w)));
});

check("Category L, M, N: Missing fields return null and NEVER fall back to today or app names", () => {
  const noMerchant = parseReceiptText(`
    Google Pay
    Payment Successful
    Amount: ₹200.00
  `);
  assert.equal(noMerchant.merchantName, null);
  assert.equal(noMerchant.paymentMethodHint, "Google Pay");
  assert.equal(noMerchant.confidence.merchant, 0);
  assert.equal(noMerchant.transactionDate, null);
  assert.equal(noMerchant.confidence.date, 0);

  const noAmount = parseReceiptText(`
    Paid to Chai Point
    Date: 18 Dec 2026
  `);
  assert.equal(noAmount.amount, null);
  assert.equal(noAmount.confidence.amount, 0);
});

check("Category P: Malformed amounts & bare phone numbers are rejected cleanly", () => {
  assert.equal(parseIndianAmountTokenToPaise("-50.00"), null);
  assert.equal(parseIndianAmountTokenToPaise("0.00"), null);
  assert.equal(parseIndianAmountTokenToPaise("12.345"), null);
  assert.equal(parseIndianAmountTokenToPaise("1,23"), null);
  assert.equal(parseIndianAmountTokenToPaise("12..34"), null);
  assert.equal(parseIndianAmountTokenToPaise("abc"), null);
  assert.equal(parseIndianAmountTokenToPaise("99999999999.00"), null);

  const phoneNotRefOrAmount = parseReceiptText(`
    Merchant: Metro Mart
    Phone: +91 9876543210
    Mobile: 9876543210
    Total: ₹310.00
  `);
  assert.equal(phoneNotRefOrAmount.amount, 310);
  assert.equal(phoneNotRefOrAmount.transactionReference, null);
});

check("Category Q: Sensitive information sanitization masks cards, OTP, CVV, A/c, phone while preserving UPI ref & merchant", () => {
  const dirty = `
    Merchant: Cafe Mocha
    Card No: 4111-2222-3333-4444
    CVV: 987
    OTP: 482910
    A/c No: 12345678901234
    Call +91 98765 43210
    Paid to Cafe Mocha
    18 Dec 2026
    Amount: ₹450.00
    UPI Transaction ID: 435219876543
  `;
  const masked = sanitizeSensitiveText(dirty);
  assert.ok(!masked.includes("4111-2222"));
  assert.ok(masked.includes("XXXX-XXXX-XXXX-4444"));
  assert.ok(!masked.includes("CVV: 987"));
  assert.ok(masked.includes("CVV: [REDACTED]"));
  assert.ok(!masked.includes("482910"));
  assert.ok(masked.includes("OTP: [REDACTED]"));
  assert.ok(!masked.includes("1234567890"));
  assert.ok(masked.includes("XXXX1234"));
  assert.ok(!masked.includes("98765 43210"));
  assert.ok(masked.includes("Cafe Mocha"));
  assert.ok(masked.includes("435219876543"));

  const parsed = parseReceiptText(dirty);
  const summary = sanitizeExtractedSummary(parsed);
  assert.equal(summary.merchantName, "Cafe Mocha");
  assert.equal(summary.amount, 450);
  assert.equal(summary.transactionReference, "435219876543");
});

check("Category R: Refund & income cues classify cleanly without auto-forcing expense", () => {
  const refund = parseReceiptText(`
    Paytm
    Refund Received
    Swiggy
    18/12/2026
    ₹199.00
  `);
  assert.equal(refund.transactionType, "refund");
  assert.ok(refund.warnings.length > 0);

  const income = parseReceiptText(`
    Google Pay
    Money Received
    18/12/2026
    ₹5,000.00
    UPI Transaction ID: 998877665544
  `);
  assert.equal(income.transactionType, "income");
});

check("Category S: Conflicting references return candidates; phone numbers excluded from references", () => {
  const multiRef = parseReceiptText(`
    Paid to BookMyShow
    Phone: 9876543210
    Transaction ID: TXN11223344
    UTR: UTR99887766
    ₹600.00
  `);
  assert.equal(multiRef.candidates.references.length, 2);
  assert.ok(!multiRef.candidates.references.some((r) => r.reference === "9876543210"));
});

check("Category T: Empty, long (>25k), malformed Unicode, and determinism checks", () => {
  const empty = parseReceiptText("   \n\t  ");
  assert.equal(empty.amount, null);
  assert.equal(empty.merchantName, null);
  assert.equal(empty.transactionDate, null);
  assert.equal(empty.transactionType, "unknown");
  assert.equal(empty.confidence.amount, 0);

  const sample = `
    Google Pay
    Payment Successful\uFFFD\u0007
    Paid to    Blue Tokai Coffee
    18 Dec 2026, 10:15 AM
    Amount: ₹320.00
    UPI Transaction ID: 556677889900
  `;
  const run1 = parseReceiptText(sample);
  const run2 = parseReceiptText(sample);
  assert.deepEqual(run1, run2);
  assert.equal(run1.merchantName, "Blue Tokai Coffee");
  assert.equal(run1.amount, 320);

  const huge = "A".repeat(30_000) + "\nTotal: ₹99.00";
  const hugeRes = parseReceiptText(huge);
  assert.ok(hugeRes.warnings.some((w) => /truncated/i.test(w)));
});

console.log(JSON.stringify({ passedTests: passed }));
