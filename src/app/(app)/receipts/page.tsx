import type { Metadata } from "next";
import { ReceiptScannerView } from "@/components/receipts/receipt-scanner-view";
import { requireUser } from "@/lib/auth/server";
import { getTransactionReferenceOptions } from "@/lib/transactions/queries";

export const metadata: Metadata = {
  title: "Receipt Scanner",
};

export const instant = false;

export default async function ReceiptsPage() {
  const user = await requireUser();
  const referenceResult = await getTransactionReferenceOptions(user.id);

  return (
    <ReceiptScannerView
      categories={referenceResult.ok ? referenceResult.data.categories : []}
      paymentMethods={
        referenceResult.ok ? referenceResult.data.paymentMethods : []
      }
      referenceLoadError={referenceResult.ok ? null : referenceResult.error}
    />
  );
}
