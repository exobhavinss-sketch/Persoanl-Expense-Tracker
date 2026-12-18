import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import { RECEIPTS_BUCKET_NAME } from "./persistence-schema";

/**
 * Uploads an image file directly from the browser into the private `receipts`
 * Supabase Storage bucket using a short-lived server-generated upload token.
 */
export async function uploadReceiptImageToSignedUrl(
  storagePath: string,
  uploadToken: string,
  file: File,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const supabase = createBrowserSupabaseClient();
    const { error } = await supabase.storage
      .from(RECEIPTS_BUCKET_NAME)
      .uploadToSignedUrl(storagePath, uploadToken, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      return {
        ok: false,
        error:
          "Uploading the receipt image to private storage failed. No database records were created; please retry.",
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        "Network error while uploading the receipt image. No database records were created; please retry.",
    };
  }
}
