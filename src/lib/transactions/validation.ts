import { z } from "zod";
import { isValidIsoDate } from "@/lib/transactions/format";

const AMOUNT_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/;
const MAX_AMOUNT = 9_999_999_999.99;

export const transactionTypeSchema = z.enum(["income", "expense"], {
  error: "Select income or expense.",
});

export const transactionIdSchema = z.uuid("Invalid transaction reference.");

export const transactionAmountSchema = z
  .string({ error: "Enter an amount." })
  .trim()
  .min(1, "Enter an amount.")
  .max(13, "Amount is too large.")
  .regex(AMOUNT_PATTERN, "Enter a valid amount with up to 2 decimal places.")
  .refine((value) => Number(value) > 0, "Amount must be greater than zero.")
  .refine(
    (value) => Number(value) <= MAX_AMOUNT,
    "Amount must be 9,999,999,999.99 or less.",
  );

export const transactionFormSchema = z
  .object({
    transactionType: transactionTypeSchema,
    merchantName: z
      .string({ error: "Enter a title." })
      .trim()
      .min(1, "Enter a title.")
      .max(120, "Title must be 120 characters or fewer."),
    amount: transactionAmountSchema,
    categoryId: z.uuid("Select a category."),
    paymentMethodId: z.uuid("Select a payment method."),
    transactionDate: z
      .string({ error: "Select a transaction date." })
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date.")
      .refine(isValidIsoDate, "Select a valid date.")
      .refine(
        (value) => value >= "2000-01-01" && value <= "2100-12-31",
        "Choose a date between 2000 and 2100.",
      ),
    spendingType: z.enum(["", "need", "want"], {
      error: "Choose Needs or Wants for an expense.",
    }),
    description: z
      .string({ error: "Description must be 500 characters or fewer." })
      .trim()
      .max(500, "Description must be 500 characters or fewer."),
  })
  .superRefine((values, ctx) => {
    if (
      values.transactionType === "expense" &&
      values.spendingType !== "need" &&
      values.spendingType !== "want"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["spendingType"],
        message: "Choose Needs or Wants for an expense.",
      });
    }
  });

export type TransactionFormValues = z.infer<typeof transactionFormSchema>;
export type TransactionFormField = keyof TransactionFormValues;
export type TransactionFieldErrors = Partial<
  Record<TransactionFormField, string>
>;

const FORM_FIELDS: ReadonlySet<string> = new Set<TransactionFormField>([
  "transactionType",
  "merchantName",
  "amount",
  "categoryId",
  "paymentMethodId",
  "transactionDate",
  "spendingType",
  "description",
]);

export function getFirstTransactionValidationMessage(
  error: z.ZodError,
): string {
  return (
    error.issues[0]?.message ??
    "Please check the highlighted fields and try again."
  );
}

export function mapTransactionFieldErrors(
  error: z.ZodError,
): TransactionFieldErrors {
  const fieldErrors: TransactionFieldErrors = {};

  for (const issue of error.issues) {
    const field = issue.path[0];

    if (
      typeof field === "string" &&
      FORM_FIELDS.has(field) &&
      !(field in fieldErrors)
    ) {
      fieldErrors[field as TransactionFormField] = issue.message;
    }
  }

  return fieldErrors;
}
