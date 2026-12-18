"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeAmountForStorage } from "@/lib/transactions/format";
import type { TransactionFieldErrors } from "@/lib/transactions/validation";
import {
  getFirstTransactionValidationMessage,
  mapTransactionFieldErrors,
  transactionFormSchema,
  transactionIdSchema,
  type TransactionFormValues,
} from "@/lib/transactions/validation";

export type TransactionMutationResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; fieldErrors?: TransactionFieldErrors };

const SESSION_EXPIRED =
  "Your session has expired. Sign in again to continue.";
const INVALID_INPUT = "Please check the highlighted fields and try again.";
const CATEGORY_UNAVAILABLE =
  "Select a category that matches this transaction type.";
const PAYMENT_UNAVAILABLE = "Select an available payment method.";
const REFERENCE_CHECK_FAILED =
  "We couldn't verify the selected details. Please try again.";
const NOT_FOUND_EDIT =
  "This transaction could not be found or you do not have permission to edit it.";
const NOT_FOUND_DELETE =
  "This transaction could not be found or you do not have permission to delete it.";
const SAVE_FAILED =
  "We couldn't save this transaction right now. Please try again.";
const DELETE_FAILED =
  "We couldn't delete this transaction right now. Please try again.";
const DB_CONSTRAINT_FAILED =
  "Some details are invalid or no longer available. Review the form and try again.";
const FORBIDDEN = "You do not have permission to change this transaction.";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

function readField(input: unknown, key: string): string {
  if (typeof input !== "object" || input === null) {
    return "";
  }

  const value = (input as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

function readFormInput(input: unknown) {
  return {
    transactionType: readField(input, "transactionType"),
    merchantName: readField(input, "merchantName"),
    amount: readField(input, "amount"),
    categoryId: readField(input, "categoryId"),
    paymentMethodId: readField(input, "paymentMethodId"),
    transactionDate: readField(input, "transactionDate"),
    spendingType: readField(input, "spendingType"),
    description: readField(input, "description"),
  };
}

function mapDbError(code: string | undefined, fallback: string): string {
  if (code === "23503" || code === "23514" || code === "22P02") {
    return DB_CONSTRAINT_FAILED;
  }

  if (code === "42501") {
    return FORBIDDEN;
  }

  return fallback;
}

function revalidateLedgerPaths(): void {
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/income");
  revalidatePath("/expenses");
  revalidatePath("/budgets");
  revalidatePath("/analytics");
  revalidatePath("/food");
}

async function verifyReferences(
  supabase: SupabaseServerClient,
  userId: string,
  values: TransactionFormValues,
): Promise<
  | { ok: true }
  | { ok: false; error: string; fieldErrors: TransactionFieldErrors }
> {
  try {
    const [categoryResult, paymentResult] = await Promise.all([
      supabase
        .from("categories")
        .select("id, transaction_type")
        .eq("id", values.categoryId)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("payment_methods")
        .select("id")
        .eq("id", values.paymentMethodId)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    if (categoryResult.error || paymentResult.error) {
      return {
        ok: false,
        error: REFERENCE_CHECK_FAILED,
        fieldErrors: {},
      };
    }

    const category = categoryResult.data as {
      transaction_type: string;
    } | null;

    if (!category || category.transaction_type !== values.transactionType) {
      return {
        ok: false,
        error: CATEGORY_UNAVAILABLE,
        fieldErrors: { categoryId: CATEGORY_UNAVAILABLE },
      };
    }

    if (!paymentResult.data) {
      return {
        ok: false,
        error: PAYMENT_UNAVAILABLE,
        fieldErrors: { paymentMethodId: PAYMENT_UNAVAILABLE },
      };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: REFERENCE_CHECK_FAILED, fieldErrors: {} };
  }
}

function buildTransactionPayload(values: TransactionFormValues) {
  return {
    amount: normalizeAmountForStorage(values.amount),
    transaction_type: values.transactionType,
    category_id: values.categoryId,
    payment_method_id: values.paymentMethodId,
    spending_type:
      values.transactionType === "expense" ? values.spendingType : null,
    merchant_name: values.merchantName,
    description: values.description.length > 0 ? values.description : null,
    transaction_date: values.transactionDate,
  };
}

export async function createTransactionAction(
  input: unknown,
): Promise<TransactionMutationResult> {
  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const parsed = transactionFormSchema.safeParse(readFormInput(input));

  if (!parsed.success) {
    return {
      ok: false,
      error: getFirstTransactionValidationMessage(parsed.error),
      fieldErrors: mapTransactionFieldErrors(parsed.error),
    };
  }

  const values = parsed.data;

  try {
    const supabase = await createClient();
    const references = await verifyReferences(supabase, user.id, values);

    if (!references.ok) {
      return references;
    }

    const { data, error } = await supabase
      .from("transactions")
      .insert({
        ...buildTransactionPayload(values),
        user_id: user.id,
        source: "manual",
      })
      .select("id")
      .single();

    if (error || !data) {
      console.error("[transactions] create failed", { code: error?.code });
      return { ok: false, error: mapDbError(error?.code, SAVE_FAILED) };
    }

    revalidateLedgerPaths();
    return { ok: true, id: (data as { id: string }).id };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

export async function updateTransactionAction(
  input: unknown,
): Promise<TransactionMutationResult> {
  const idParsed = transactionIdSchema.safeParse(readField(input, "id"));

  if (!idParsed.success) {
    return {
      ok: false,
      error: idParsed.error.issues[0]?.message ?? INVALID_INPUT,
    };
  }

  const parsed = transactionFormSchema.safeParse(readFormInput(input));

  if (!parsed.success) {
    return {
      ok: false,
      error: getFirstTransactionValidationMessage(parsed.error),
      fieldErrors: mapTransactionFieldErrors(parsed.error),
    };
  }

  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const id = idParsed.data;
  const values = parsed.data;

  try {
    const supabase = await createClient();

    const { data: existing, error: existingError } = await supabase
      .from("transactions")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingError) {
      console.error("[transactions] update lookup failed", {
        code: existingError.code,
      });
      return { ok: false, error: SAVE_FAILED };
    }

    if (!existing) {
      return { ok: false, error: NOT_FOUND_EDIT };
    }

    const references = await verifyReferences(supabase, user.id, values);

    if (!references.ok) {
      return references;
    }

    const { data: updated, error: updateError } = await supabase
      .from("transactions")
      .update(buildTransactionPayload(values))
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (updateError) {
      console.error("[transactions] update failed", {
        code: updateError.code,
      });
      return { ok: false, error: mapDbError(updateError.code, SAVE_FAILED) };
    }

    if (!updated) {
      return { ok: false, error: NOT_FOUND_EDIT };
    }

    revalidateLedgerPaths();
    return { ok: true, id };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

export async function deleteTransactionAction(
  input: unknown,
): Promise<TransactionMutationResult> {
  const idParsed = transactionIdSchema.safeParse(readField(input, "id"));

  if (!idParsed.success) {
    return {
      ok: false,
      error: idParsed.error.issues[0]?.message ?? INVALID_INPUT,
    };
  }

  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const id = idParsed.data;

  try {
    const supabase = await createClient();

    const { data: deleted, error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("[transactions] delete failed", { code: error.code });
      return { ok: false, error: mapDbError(error.code, DELETE_FAILED) };
    }

    if (!deleted) {
      return { ok: false, error: NOT_FOUND_DELETE };
    }

    revalidateLedgerPaths();
    return { ok: true, id };
  } catch {
    return { ok: false, error: DELETE_FAILED };
  }
}
