import { z } from "zod";
import { isValidIsoDate } from "@/lib/transactions/format";

const BUDGET_AMOUNT_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/;
export const MAX_BUDGET_AMOUNT = 9_999_999_999.99;

export const budgetPeriodSchema = z.enum(["weekly", "monthly"], {
  error: "Choose weekly or monthly.",
});

export const budgetIdSchema = z.uuid("Invalid budget reference.");

export const budgetAmountSchema = z
  .string({ error: "Enter a budget amount." })
  .trim()
  .min(1, "Enter a budget amount.")
  .max(13, "Amount is too large.")
  .regex(
    BUDGET_AMOUNT_PATTERN,
    "Enter a valid amount with up to 2 decimal places.",
  )
  .refine(
    (value) => Number(value) > 0,
    "Budget amount must be greater than zero.",
  )
  .refine(
    (value) => Number(value) <= MAX_BUDGET_AMOUNT,
    "Amount must be 9,999,999,999.99 or less.",
  );

const budgetDateSchema = z
  .string({ error: "Select a date." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date.")
  .refine(isValidIsoDate, "Select a valid date.")
  .refine(
    (value) => value >= "2000-01-01" && value <= "2100-12-31",
    "Choose a date between 2000 and 2100.",
  );

export const budgetFormSchema = z
  .object({
    categoryId: z.union(
      [z.literal(""), z.uuid("Select a valid expense category.")],
      { error: "Select a valid expense category." },
    ),
    budgetAmount: budgetAmountSchema,
    period: budgetPeriodSchema,
    startDate: budgetDateSchema,
    endDate: budgetDateSchema,
  })
  .superRefine((values, ctx) => {
    if (values.endDate < values.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after the start date.",
      });
    }
  });

export type BudgetFormValues = z.infer<typeof budgetFormSchema>;
export type BudgetFormField = keyof BudgetFormValues;
export type BudgetFieldErrors = Partial<Record<BudgetFormField, string>>;

const BUDGET_FORM_FIELDS: ReadonlySet<string> = new Set<BudgetFormField>([
  "categoryId",
  "budgetAmount",
  "period",
  "startDate",
  "endDate",
]);

export function getFirstBudgetValidationMessage(error: z.ZodError): string {
  return (
    error.issues[0]?.message ??
    "Please check the highlighted fields and try again."
  );
}

export function mapBudgetFieldErrors(error: z.ZodError): BudgetFieldErrors {
  const fieldErrors: BudgetFieldErrors = {};

  for (const issue of error.issues) {
    const field = issue.path[0];

    if (
      typeof field === "string" &&
      BUDGET_FORM_FIELDS.has(field) &&
      !(field in fieldErrors)
    ) {
      fieldErrors[field as BudgetFormField] = issue.message;
    }
  }

  return fieldErrors;
}
