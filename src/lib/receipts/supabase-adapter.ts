import crypto from "node:crypto";
import type { createClient } from "@/lib/supabase/server";
import { getTransactionReferenceOptions } from "@/lib/transactions/queries";
import { detectReceiptDuplicatesForUser } from "./duplicate-detection";
import { DEFAULT_DATE_TOLERANCE_DAYS } from "./duplicate-detection/matching";
import { fetchDuplicateCandidateRows } from "./duplicate-detection/queries";
import type { ReceiptPersistenceAdapter } from "./persistence-service";
import { RECEIPTS_BUCKET_NAME } from "./persistence-schema";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export function createSupabaseReceiptPersistenceAdapter(
  supabase: SupabaseServerClient,
): ReceiptPersistenceAdapter {
  return {
    generateUuid: () => crypto.randomUUID(),

    getReferenceOptions: async (userId) => {
      const res = await getTransactionReferenceOptions(userId);
      if (!res.ok) {
        return res;
      }
      return {
        ok: true,
        categories: res.data.categories,
        paymentMethods: res.data.paymentMethods,
      };
    },

    checkDuplicates: (userId, input) =>
      detectReceiptDuplicatesForUser(userId, input, {
        dateToleranceDays: DEFAULT_DATE_TOLERANCE_DAYS,
        fetchCandidates: fetchDuplicateCandidateRows,
      }),

    async createSignedUploadUrl(storagePath) {
      const { data, error } = await supabase.storage
        .from(RECEIPTS_BUCKET_NAME)
        .createSignedUploadUrl(storagePath, { upsert: false });

      if (error || !data) {
        return {
          ok: false,
          error: "Could not authorize secure upload URL. Please try again.",
        };
      }

      return {
        ok: true,
        signedUrl: data.signedUrl,
        token: data.token,
        path: data.path,
      };
    },

    async createSignedPreviewUrl(storagePath, expiresInSeconds) {
      const { data, error } = await supabase.storage
        .from(RECEIPTS_BUCKET_NAME)
        .createSignedUrl(storagePath, expiresInSeconds);

      if (error || !data?.signedUrl) {
        return {
          ok: false,
          error: "Could not generate private receipt preview URL.",
        };
      }

      return { ok: true, signedUrl: data.signedUrl };
    },

    async removeStorageObject(storagePath) {
      const { error } = await supabase.storage
        .from(RECEIPTS_BUCKET_NAME)
        .remove([storagePath]);

      if (!error) {
        return { ok: true };
      }

      const msg = error.message ?? "";
      if (/not\s*found|404/i.test(msg)) {
        return { ok: false, notFound: true, error: msg };
      }

      return { ok: false, error: msg || "Storage object removal failed." };
    },

    async findReceiptById(userId, receiptId) {
      const { data, error } = await supabase
        .from("receipts")
        .select("id, user_id, transaction_id, storage_path, extraction_status")
        .eq("id", receiptId)
        .eq("user_id", userId)
        .maybeSingle();

      if (error) {
        return { ok: false, error: "Could not verify receipt record." };
      }

      if (!data) {
        return { ok: true, receipt: null };
      }

      const row = data as {
        id: string;
        user_id: string;
        transaction_id: string | null;
        storage_path: string;
        extraction_status: string;
      };

      return {
        ok: true,
        receipt: {
          id: row.id,
          userId: row.user_id,
          transactionId: row.transaction_id,
          storagePath: row.storage_path,
          extractionStatus: row.extraction_status,
        },
      };
    },

    async insertPendingReceipt(params) {
      const { error } = await supabase.from("receipts").insert({
        id: params.id,
        user_id: params.userId,
        storage_path: params.storagePath,
        original_filename: params.originalFilename,
        mime_type: params.mimeType,
        file_size: params.fileSize,
        extraction_status: "pending",
        extracted_data: params.extractedData,
      });

      if (error) {
        return {
          ok: false,
          error: "Could not record receipt metadata in database.",
        };
      }

      return { ok: true };
    },

    async deletePendingReceipt(userId, receiptId) {
      const { error } = await supabase
        .from("receipts")
        .delete()
        .eq("id", receiptId)
        .eq("user_id", userId)
        .is("transaction_id", null);

      if (error) {
        return { ok: false, error: "Could not roll back pending receipt row." };
      }

      return { ok: true };
    },

    async confirmReceiptTransactionRpc(params) {
      const { data, error } = await supabase.rpc(
        "confirm_receipt_transaction",
        {
          p_receipt_id: params.receiptId,
          p_transaction_type: params.transactionType,
          p_merchant_name: params.merchantName,
          p_amount: params.amountDecimal,
          p_transaction_date: params.transactionDate,
          p_transaction_time: params.transactionTime,
          p_category_id: params.categoryId,
          p_payment_method_id: params.paymentMethodId,
          p_spending_type: params.spendingType,
          p_transaction_reference: params.transactionReference,
          p_notes: params.notes,
          p_extracted_data: params.extractedData,
        },
      );

      if (error) {
        return {
          ok: false,
          error: error.message || "Could not confirm receipt transaction.",
          code: error.code,
        };
      }

      const row = Array.isArray(data)
        ? (data[0] as { transaction_id?: string; receipt_id?: string } | undefined)
        : (data as { transaction_id?: string; receipt_id?: string } | null);

      if (!row?.transaction_id || !row?.receipt_id) {
        return {
          ok: false,
          error: "Transaction confirmation returned incomplete identifiers.",
        };
      }

      return {
        ok: true,
        transactionId: row.transaction_id,
        receiptId: row.receipt_id,
      };
    },

    async deleteReceiptRowOnly(userId, receiptId) {
      const { error } = await supabase
        .from("receipts")
        .delete()
        .eq("id", receiptId)
        .eq("user_id", userId);

      if (error) {
        return {
          ok: false,
          error: "Could not remove receipt metadata record.",
        };
      }

      return { ok: true };
    },
  };
}
