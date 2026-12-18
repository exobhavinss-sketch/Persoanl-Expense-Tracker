"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/server";
import {
  completeReceiptTransactionForUser,
  deleteReceiptForUser,
  getReceiptPreviewUrlForUser,
  prepareReceiptUploadForUser,
  type CompleteReceiptResult,
  type DeleteReceiptResult,
  type PrepareUploadResult,
  type ReceiptPreviewResult,
} from "@/lib/receipts/persistence-service";
import type { ReceiptReviewValues } from "@/lib/receipts/review-schema";
import { createSupabaseReceiptPersistenceAdapter } from "@/lib/receipts/supabase-adapter";
import type { SanitizedReceiptSummary } from "@/lib/receipts/types";
import { createClient } from "@/lib/supabase/server";

function revalidatePersistencePaths(): void {
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/income");
  revalidatePath("/expenses");
  revalidatePath("/budgets");
  revalidatePath("/analytics");
  revalidatePath("/food");
  revalidatePath("/receipts");
  revalidatePath("/receipts/history");
}

export async function prepareReceiptUploadAction(
  input: unknown,
): Promise<PrepareUploadResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Your session has expired. Sign in again to continue.",
    };
  }

  const supabase = await createClient();
  const adapter = createSupabaseReceiptPersistenceAdapter(supabase);
  return prepareReceiptUploadForUser(user.id, input, adapter);
}

export async function completeReceiptTransactionAction(input: {
  receiptId: string;
  storagePath: string;
  review: ReceiptReviewValues;
  file: { originalFilename: string; mimeType: string; fileSize: number };
  duplicateAcknowledged: boolean;
  refundDetected: boolean;
  extractedSummary?: SanitizedReceiptSummary | null;
}): Promise<CompleteReceiptResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Your session has expired. Sign in again to continue.",
    };
  }

  const supabase = await createClient();
  const adapter = createSupabaseReceiptPersistenceAdapter(supabase);
  const result = await completeReceiptTransactionForUser(
    user.id,
    input,
    adapter,
  );

  if (result.ok) {
    revalidatePersistencePaths();
  }

  return result;
}

const receiptIdParamSchema = z.uuid("Invalid receipt identifier.");

export async function getReceiptPreviewUrlAction(
  receiptId: string,
): Promise<ReceiptPreviewResult> {
  const parsedId = receiptIdParamSchema.safeParse(receiptId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid receipt identifier." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }

  const supabase = await createClient();
  const adapter = createSupabaseReceiptPersistenceAdapter(supabase);
  return getReceiptPreviewUrlForUser(user.id, parsedId.data, adapter);
}

export async function deleteReceiptAction(
  receiptId: string,
): Promise<DeleteReceiptResult> {
  const parsedId = receiptIdParamSchema.safeParse(receiptId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid receipt identifier." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }

  const supabase = await createClient();
  const adapter = createSupabaseReceiptPersistenceAdapter(supabase);
  const result = await deleteReceiptForUser(user.id, parsedId.data, adapter);

  if (result.ok) {
    revalidatePersistencePaths();
  }

  return result;
}
