"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/server";
import { normalizeAmountForStorage } from "@/lib/transactions/format";
import {
  budgetFormSchema,
  budgetIdSchema,
  getFirstBudgetValidationMessage,
  mapBudgetFieldErrors,
  type BudgetFieldErrors,
  type BudgetFormValues,
} from "@/lib/budgets/validation";
import { createClient } from "@/lib/supabase/server";

export type BudgetMutationResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; fieldErrors?: BudgetFieldErrors };

const SESSION_EXPIRED =
  "Your session has expired. Sign in again to continue.";
const INVALID_INPUT = "Please check the highlighted fields and try again.";
const CATEGORY_UNAVAILABLE =
  "Select an expense category that belongs to your account.";
const REFERENCE_CHECK_FAILED =
  "We couldn't verify the selected category. Please try again.";
const NOT_FOUND_EDIT =
  "This budget could not be found or you do not have permission to edit it.";
const NOT_FOUND_DELETE =
  "This budget could not be found or you do not have permission to delete it.";
const SAVE_FAILED =
  "We couldn't save this budget right now. Please try again.";
const DELETE_FAILED =
  "We couldn't delete this budget right now. Please try again.";
const DUPLICATE_BUDGET =
  "A budget with the same category (or overall), period, and start date already exists.";
const DB_CONSTRAINT_FAILED =
  "Enter a valid budget amount and date range, then try again.";
const FORBIDDEN = "You do not have permission to change this budget.";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const INVALID_FIELD_VALUE = "__invalid__";

function readField(input: unknown, key: string): string {
  if (typeof input !== "object" || input === null) {
    return "";
  }

  const value = (input as Record<string, unknown>)[key];

  if (typeof value === "string") {
    return value;
  }

  return value === undefined || value === null ? "" : INVALID_FIELD_VALUE;
}

function readBudgetFormInput(input: unknown) {
  return {
    categoryId: readField(input, "categoryId"),
    budgetAmount: readField(input, "budgetAmount"),
    period: readField(input, "period"),
    startDate: readField(input, "startDate"),
    endDate: readField(input, "endDate"),
  };
}

function mapDbError(code: string | undefined, fallback: string): string {
  if (code === "23505") {
    return DUPLICATE_BUDGET;
  }

  if (code === "23514" || code === "22P02") {
    return DB_CONSTRAINT_FAILED;
  }

  if (code === "23503") {
    return CATEGORY_UNAVAILABLE;
  }

  if (code === "42501") {
    return FORBIDDEN;
  }

  return fallback;
}

function revalidateBudgetPaths(): void {
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  revalidatePath("/food");
}

async function verifyCategory(
  supabase: SupabaseServerClient,
  userId: string,
  categoryId: string,
): Promise<
  | { ok: true }
  | { ok: false; error: string; fieldErrors: BudgetFieldErrors }
> {
  if (!categoryId) {
    return { ok: true };
  }

  try {
    const { data, error } = await supabase
      .from("categories")
      .select("id, transaction_type")
      .eq("id", categoryId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      return { ok: false, error: REFERENCE_CHECK_FAILED, fieldErrors: {} };
    }

    const category = data as {
      id: string;
      transaction_type: string;
    } | null;

    if (!category || category.transaction_type !== "expense") {
      return {
        ok: false,
        error: CATEGORY_UNAVAILABLE,
        fieldErrors: { categoryId: CATEGORY_UNAVAILABLE },
      };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: REFERENCE_CHECK_FAILED, fieldErrors: {} };
  }
}

function buildBudgetPayload(values: BudgetFormValues) {
  return {
    category_id: values.categoryId || null,
    budget_amount: normalizeAmountForStorage(values.budgetAmount),
    period: values.period,
    start_date: values.startDate,
    end_date: values.endDate,
    transaction_type: "expense",
  };
}

export async function createBudgetAction(
  input: unknown,
): Promise<BudgetMutationResult> {
  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const parsed = budgetFormSchema.safeParse(readBudgetFormInput(input));

  if (!parsed.success) {
    return {
      ok: false,
      error: getFirstBudgetValidationMessage(parsed.error),
      fieldErrors: mapBudgetFieldErrors(parsed.error),
    };
  }

  const values = parsed.data;

  try {
    const supabase = await createClient();
    const categoryCheck = await verifyCategory(
      supabase,
      user.id,
      values.categoryId,
    );

    if (!categoryCheck.ok) {
      return categoryCheck;
    }

    const { data, error } = await supabase
      .from("budgets")
      .insert({
        ...buildBudgetPayload(values),
        user_id: user.id,
      })
      .select("id")
      .single();

    if (error || !data) {
      console.error("[budgets] create failed", { code: error?.code });
      return { ok: false, error: mapDbError(error?.code, SAVE_FAILED) };
    }

    revalidateBudgetPaths();
    return { ok: true, id: (data as { id: string }).id };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

export async function updateBudgetAction(
  input: unknown,
): Promise<BudgetMutationResult> {
  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const idParsed = budgetIdSchema.safeParse(readField(input, "id"));

  if (!idParsed.success) {
    return {
      ok: false,
      error: idParsed.error.issues[0]?.message ?? INVALID_INPUT,
    };
  }

  const parsed = budgetFormSchema.safeParse(readBudgetFormInput(input));

  if (!parsed.success) {
    return {
      ok: false,
      error: getFirstBudgetValidationMessage(parsed.error),
      fieldErrors: mapBudgetFieldErrors(parsed.error),
    };
  }

  const id = idParsed.data;
  const values = parsed.data;

  try {
    const supabase = await createClient();

    const { data: existing, error: existingError } = await supabase
      .from("budgets")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingError) {
      console.error("[budgets] update lookup failed", {
        code: existingError.code,
      });
      return { ok: false, error: SAVE_FAILED };
    }

    if (!existing) {
      return { ok: false, error: NOT_FOUND_EDIT };
    }

    const categoryCheck = await verifyCategory(
      supabase,
      user.id,
      values.categoryId,
    );

    if (!categoryCheck.ok) {
      return categoryCheck;
    }

    const { data: updated, error: updateError } = await supabase
      .from("budgets")
      .update(buildBudgetPayload(values))
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (updateError) {
      console.error("[budgets] update failed", { code: updateError.code });
      return { ok: false, error: mapDbError(updateError.code, SAVE_FAILED) };
    }

    if (!updated) {
      return { ok: false, error: NOT_FOUND_EDIT };
    }

    revalidateBudgetPaths();
    return { ok: true, id };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

export async function deleteBudgetAction(
  input: unknown,
): Promise<BudgetMutationResult> {
  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const idParsed = budgetIdSchema.safeParse(readField(input, "id"));

  if (!idParsed.success) {
    return {
      ok: false,
      error: idParsed.error.issues[0]?.message ?? INVALID_INPUT,
    };
  }

  const id = idParsed.data;

  try {
    const supabase = await createClient();

    const { data: deleted, error } = await supabase
      .from("budgets")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("[budgets] delete failed", { code: error.code });
      return { ok: false, error: mapDbError(error.code, DELETE_FAILED) };
    }

    if (!deleted) {
      return { ok: false, error: NOT_FOUND_DELETE };
    }

    revalidateBudgetPaths();
    return { ok: true, id };
  } catch {
    return { ok: false, error: DELETE_FAILED };
  }
}
