export type TimeExtractionResult = Readonly<{
  transactionTime: string | null;
  confidence: number;
}>;

const TIME_12H_REGEX =
  /\b(0?[1-9]|1[0-2]):([0-5]\d)(?::([0-5]\d))?\s*(AM|PM)\b/i;
const TIME_24H_REGEX =
  /(?<![\d:-])\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b(?![\d:-])/;

export function extractTransactionTime(
  lines: readonly string[],
): TimeExtractionResult {
  for (const line of lines) {
    const m12 = line.match(TIME_12H_REGEX);
    if (m12) {
      let hour = Number.parseInt(m12[1], 10);
      const minute = Number.parseInt(m12[2], 10);
      const meridiem = m12[4].toUpperCase();

      if (meridiem === "AM") {
        if (hour === 12) hour = 0;
      } else if (hour !== 12) {
        hour += 12;
      }

      return {
        transactionTime: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
        confidence: 0.92,
      };
    }
  }

  for (const line of lines) {
    // Skip lines that are clearly pure reference numbers without colon-time cues
    const m24 = line.match(TIME_24H_REGEX);
    if (m24) {
      const hour = Number.parseInt(m24[1], 10);
      const minute = Number.parseInt(m24[2], 10);
      if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
        return {
          transactionTime: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
          confidence: 0.85,
        };
      }
    }
  }

  return {
    transactionTime: null,
    confidence: 0,
  };
}
