export const MAX_OCR_INPUT_LENGTH = 25_000;
export const MAX_RECEIPT_MERCHANT_LENGTH = 120;
export const MAX_RECEIPT_REFERENCE_LENGTH = 128;
export const MAX_RECEIPT_AMOUNT_PAISE = 999_999_999_999; // 9,999,999,999.99 INR
export const MIN_RECEIPT_YEAR = 2000;
export const MAX_RECEIPT_YEAR = 2100;
export const MAX_CANDIDATES_PER_FIELD = 5;

/**
 * Strips replacement/control characters, caps extreme input sizes cleanly,
 * and splits OCR text into normalized non-empty lines without mutating meaning.
 */
export function normalizeOcrTextLines(rawText: string): {
  lines: string[];
  truncated: boolean;
} {
  if (typeof rawText !== "string" || rawText.length === 0) {
    return { lines: [], truncated: false };
  }

  const truncated = rawText.length > MAX_OCR_INPUT_LENGTH;
  const bounded = truncated ? rawText.slice(0, MAX_OCR_INPUT_LENGTH) : rawText;

  // Strip null/control characters (keep \n and \r and \t) and Unicode replacement glyphs
  const cleaned = bounded
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\uFFFD]/g, " ")
    .replace(/\r\n?/g, "\n");

  const lines = cleaned
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .filter((line) => line.length > 0);

  return { lines, truncated };
}

/**
 * Normalizes a numeric token inside a candidate amount expression only (never globally),
 * fixing common OCR confusion (`O`/`o` -> `0`) and spaces inside numbers, while validating
 * integer paise bounds and rejecting malformed decimals or invalid groupings.
 */
export function parseIndianAmountTokenToPaise(rawToken: string): number | null {
  if (typeof rawToken !== "string") {
    return null;
  }

  // Collapse spaces around separators or inside digits ONLY within candidate token
  let token = rawToken.trim().replace(/\s+/g, "");
  // Convert OCR O/o to 0 only when the remaining characters look numeric
  if (!/^[0-9Oo.,]+$/.test(token)) {
    return null;
  }
  token = token.replace(/[Oo]/g, "0");

  // Reject tokens ending or starting cleanly with punctuation errors
  if (/^[.,]|[.,]$/.test(token)) {
    return null;
  }

  // Multiple dots are malformed
  const dotParts = token.split(".");
  if (dotParts.length > 2) {
    return null;
  }

  const wholeWithCommas = dotParts[0] ?? "";
  const fractionPart = dotParts[1];

  if (fractionPart !== undefined) {
    if (!/^\d{1,2}$/.test(fractionPart)) {
      return null;
    }
  }

  // Validate commas when present (supports plain digits, Western 3-digit, or Indian 2-2-3 grouping)
  let wholeDigits: string;
  if (wholeWithCommas.includes(",")) {
    const validIndianOrWestern =
      /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})$/.test(
        wholeWithCommas,
      );
    if (!validIndianOrWestern) {
      return null;
    }
    wholeDigits = wholeWithCommas.replace(/,/g, "");
  } else {
    if (!/^\d+$/.test(wholeWithCommas)) {
      return null;
    }
    wholeDigits = wholeWithCommas;
  }

  if (wholeDigits.length > 10) {
    return null;
  }

  const wholeNum = Number.parseInt(wholeDigits, 10);
  const fractionNum =
    fractionPart === undefined
      ? 0
      : Number.parseInt(fractionPart.padEnd(2, "0"), 10);

  if (!Number.isFinite(wholeNum) || !Number.isFinite(fractionNum)) {
    return null;
  }

  const paise = wholeNum * 100 + fractionNum;
  if (paise <= 0 || paise > MAX_RECEIPT_AMOUNT_PAISE) {
    return null;
  }

  return paise;
}

export function clampConfidence(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return Math.round(value * 100) / 100;
}
