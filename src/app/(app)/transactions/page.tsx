import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Transactions",
};

export const instant = false;

export default async function TransactionsPage() {
  await requireUser();

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Transactions"
        description="Review every purchase, transfer, and deposit in one chronological ledger."
      />
      <ModulePlaceholder
        icon={ArrowLeftRight}
        title="Transaction ledger"
        description="The protected workspace shell is ready for your transaction history."
        detail="Transaction capture, filtering, and editing will be built in a later phase. No sample transactions are shown here."
      />
    </>
  );
}
