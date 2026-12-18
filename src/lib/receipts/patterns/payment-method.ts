export type PaymentMethodDetectionResult = Readonly<{
  paymentMethodHint: string | null;
  confidence: number;
}>;

const PAYMENT_METHOD_RULES: ReadonlyArray<{
  hint: string;
  patterns: readonly RegExp[];
  confidence: number;
}> = [
  {
    hint: "Google Pay",
    patterns: [/\bgoogle\s*pay\b/i, /\bgpay\b/i, /@ok(?:axis|hdfcbank|icici|sbi)\b/i],
    confidence: 0.95,
  },
  {
    hint: "PhonePe",
    patterns: [/\bphonepe\b/i, /\bphone\s*pe\b/i, /@ybl\b/i, /@ibl\b/i, /@axl\b/i],
    confidence: 0.95,
  },
  {
    hint: "Paytm",
    patterns: [/\bpaytm\b/i, /@paytm\b/i, /@ptyes\b/i],
    confidence: 0.95,
  },
  {
    hint: "Samsung Wallet",
    patterns: [/\bsamsung\s*(?:wallet|pay)\b/i],
    confidence: 0.95,
  },
  {
    hint: "BHIM",
    patterns: [/\bbhim\b/i, /@upi\b/i],
    confidence: 0.92,
  },
  {
    hint: "Credit Card",
    patterns: [
      /\bcredit\s*card\b/i,
      /\bcc\s*(?:payment|paid|ending)\b/i,
      /\bvisa\s+credit\b/i,
      /\bmastercard\s+credit\b/i,
    ],
    confidence: 0.92,
  },
  {
    hint: "Debit Card",
    patterns: [
      /\bdebit\s*card\b/i,
      /\bdc\s*(?:payment|paid|ending)\b/i,
      /\bvisa\s+debit\b/i,
      /\bmastercard\s+debit\b/i,
    ],
    confidence: 0.92,
  },
  {
    hint: "Bank Transfer",
    patterns: [/\bbank\s*transfer\b/i, /\bneft\b/i, /\bimps\b/i, /\brtgs\b/i],
    confidence: 0.9,
  },
  {
    hint: "Cash",
    patterns: [/\bcash\s*(?:received|paid|tendered|payment)\b/i, /\bpaid\s+(?:by|via|in)\s+cash\b/i],
    confidence: 0.88,
  },
  {
    hint: "Card",
    patterns: [/\bvisa\b/i, /\bmastercard\b/i, /\brupay\b/i, /\bcard\s*payment\b/i],
    confidence: 0.78,
  },
  {
    hint: "UPI",
    patterns: [
      /\bupi\s*(?:transaction|ref|reference|payment|id)\b/i,
      /\bpaid\s+(?:via|by|using)\s+upi\b/i,
      /\bupi\b/i,
    ],
    confidence: 0.82,
  },
  {
    hint: "Cash",
    patterns: [/\bcash\b/i],
    confidence: 0.72,
  },
];

export function detectPaymentMethodHint(
  lines: readonly string[],
): PaymentMethodDetectionResult {
  const joined = lines.join("\n");

  for (const rule of PAYMENT_METHOD_RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(joined)) {
        return {
          paymentMethodHint: rule.hint,
          confidence: rule.confidence,
        };
      }
    }
  }

  return {
    paymentMethodHint: null,
    confidence: 0,
  };
}
