"use server";

import { revalidatePath } from "next/cache";
import { deleteTransactionAction } from "@/app/actions/transactions";
import { getCurrentUser } from "@/lib/auth/server";
import { FOOD_CATEGORY_LABELS } from "@/lib/food/types";
import {
  foodExpenseFormSchema,
  foodExpenseIdSchema,
  getFirstFoodValidationMessage,
  mapFoodFieldErrors,
  normalizeTimeForStorage,
  type FoodExpenseFieldErrors,
  type FoodExpenseFormValues,
} from "@/lib/food/validation";
import { createClient } from "@/lib/supabase/server";
import { normalizeAmountForStorage } from "@/lib/transactions/format";

export type FoodMutationResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; fieldErrors?: FoodExpenseFieldErrors };

const SESSION_EXPIRED =
  "Your session has expired. Sign in again to continue.";
const INVALID_INPUT = "Please check the highlighted fields and try again.";
const CATEGORY_UNAVAILABLE =
  "Select a valid Food or Groceries category that belongs to your account.";
const PAYMENT_UNAVAILABLE = "Select an available payment method.";
const REFERENCE_CHECK_FAILED =
  "We couldn't verify the selected category or payment method. Please try again.";
const NOT_FOUND_EDIT =
  "This food expense could not be found or you do not have permission to edit it.";
const SAVE_FAILED =
  "We couldn't save this food expense right now. Please try again.";
const DB_CONSTRAINT_FAILED =
  "Some food expense details are invalid. Review the form and try again.";
const FORBIDDEN = "You do not have permission to change this food expense.";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

function readField(input: unknown, key: string): string {
  if (typeof input !== "object" || input === null) {
    return "";
  }
  const value = (input as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

function readFoodFormInput(input: unknown) {
  return {
    amount: readField(input, "amount"),
    categoryId: readField(input, "categoryId"),
    foodCategory: readField(input, "foodCategory"),
    mealType: readField(input, "mealType"),
    foodType: readField(input, "foodType"),
    transactionDate: readField(input, "transactionDate"),
    transactionTime: readField(input, "transactionTime"),
    restaurantName: readField(input, "restaurantName"),
    foodItem: readField(input, "foodItem"),
    quantity: readField(input, "quantity"),
    paymentMethodId: readField(input, "paymentMethodId"),
    spendingType: readField(input, "spendingType"),
    description: readField(input, "description"),
    notes: readField(input, "notes"),
  };
}

function mapFoodDbError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
): string {
  if (!error) {
    return fallback;
  }

  if (error.code === "P0002") {
    return NOT_FOUND_EDIT;
  }
  if (error.code === "42501") {
    return FORBIDDEN;
  }
  if (error.code === "23503" || error.code === "23514" || error.code === "22P02") {
    return DB_CONSTRAINT_FAILED;
  }

  return fallback;
}

function revalidateAllFoodRelatedPaths(): void {
  revalidatePath("/food");
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/expenses");
  revalidatePath("/budgets");
  revalidatePath("/analytics");
}

async function verifyFoodReferences(
  supabase: SupabaseServerClient,
  userId: string,
  values: FoodExpenseFormValues,
): Promise<
  | { ok: true }
  | { ok: false; error: string; fieldErrors: FoodExpenseFieldErrors }
> {
  try {
    const [categoryRes, paymentRes] = await Promise.all([
      supabase
        .from("categories")
        .select("id, name, transaction_type, is_food_category")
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

    if (categoryRes.error || paymentRes.error) {
      return {
        ok: false,
        error: REFERENCE_CHECK_FAILED,
        fieldErrors: {},
      };
    }

    const cat = categoryRes.data as {
      id: string;
      name: string;
      transaction_type: string;
      is_food_category: boolean;
    } | null;

    const isFoodCat =
      cat !== null &&
      cat.transaction_type === "expense" &&
      (Boolean(cat.is_food_category) ||
        ["food", "groceries"].includes(cat.name.trim().toLowerCase()));

    if (!isFoodCat) {
      return {
        ok: false,
        error: CATEGORY_UNAVAILABLE,
        fieldErrors: { categoryId: CATEGORY_UNAVAILABLE },
      };
    }

    if (!paymentRes.data) {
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

function deriveTransactionMerchantTitle(values: FoodExpenseFormValues): string {
  if (values.restaurantName.trim().length > 0) {
    return values.restaurantName.trim().slice(0, 120);
  }
  if (values.foodItem.trim().length > 0) {
    return values.foodItem.trim().slice(0, 120);
  }
  return FOOD_CATEGORY_LABELS[values.foodCategory];
}

function buildRpcArgs(values: FoodExpenseFormValues) {
  return {
    p_amount: Number(normalizeAmountForStorage(values.amount)),
    p_category_id: values.categoryId,
    p_payment_method_id: values.paymentMethodId,
    p_spending_type: values.spendingType,
    p_transaction_date: values.transactionDate,
    p_transaction_time: normalizeTimeForStorage(values.transactionTime),
    p_merchant_name: deriveTransactionMerchantTitle(values),
    p_description: values.description.length > 0 ? values.description : null,
    p_tx_notes: values.notes.length > 0 ? values.notes : null,
    p_food_category: values.foodCategory,
    p_meal_type: values.mealType,
    p_food_type: values.foodType.length > 0 ? values.foodType : null,
    p_food_item: values.foodItem.length > 0 ? values.foodItem : null,
    p_restaurant_name:
      values.restaurantName.length > 0 ? values.restaurantName : null,
    p_quantity: values.quantity.length > 0 ? Number(values.quantity) : null,
    p_food_notes: values.notes.length > 0 ? values.notes : null,
  };
}

export async function createFoodExpenseAction(
  input: unknown,
): Promise<FoodMutationResult> {
  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const parsed = foodExpenseFormSchema.safeParse(readFoodFormInput(input));
  if (!parsed.success) {
    return {
      ok: false,
      error: getFirstFoodValidationMessage(parsed.error),
      fieldErrors: mapFoodFieldErrors(parsed.error),
    };
  }

  const values = parsed.data;

  try {
    const supabase = await createClient();
    const refs = await verifyFoodReferences(supabase, user.id, values);

    if (!refs.ok) {
      return refs;
    }

    const { data, error } = await supabase.rpc(
      "create_food_expense",
      buildRpcArgs(values),
    );

    if (error || typeof data !== "string") {
      console.error("[food] create rpc failed", { code: error?.code });
      return { ok: false, error: mapFoodDbError(error, SAVE_FAILED) };
    }

    revalidateAllFoodRelatedPaths();
    return { ok: true, id: data };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

export async function updateFoodExpenseAction(
  input: unknown,
): Promise<FoodMutationResult> {
  const idParsed = foodExpenseIdSchema.safeParse(readField(input, "id"));
  if (!idParsed.success) {
    return {
      ok: false,
      error: idParsed.error.issues[0]?.message ?? INVALID_INPUT,
    };
  }

  const parsed = foodExpenseFormSchema.safeParse(readFoodFormInput(input));
  if (!parsed.success) {
    return {
      ok: false,
      error: getFirstFoodValidationMessage(parsed.error),
      fieldErrors: mapFoodFieldErrors(parsed.error),
    };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: SESSION_EXPIRED };
  }

  const transactionId = idParsed.data;
  const values = parsed.data;

  try {
    const supabase = await createClient();
    const refs = await verifyFoodReferences(supabase, user.id, values);

    if (!refs.ok) {
      return refs;
    }

    const { data, error } = await supabase.rpc("update_food_expense", {
      p_transaction_id: transactionId,
      ...buildRpcArgs(values),
    });

    if (error || typeof data !== "string") {
      console.error("[food] update rpc failed", { code: error?.code });
      return { ok: false, error: mapFoodDbError(error, SAVE_FAILED) };
    }

    revalidateAllFoodRelatedPaths();
    return { ok: true, id: data };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

export async function deleteFoodExpenseAction(
  input: unknown,
): Promise<{ ok: true; id?: string } | { ok: false; error: string }> {
  const result = await deleteTransactionAction(input);
  if (result.ok) {
    revalidatePath("/food");
  }
  return result;
}
