import { AppShell } from "@/components/layout/AppShell";
import { PurchaseReceipts } from "@/components/commerce/PurchaseReceipts";

export default async function PurchasesPage({ searchParams }: PageProps<"/compras">) {
  const { compra } = await searchParams;
  return (
    <AppShell activePage="profile">
      <PurchaseReceipts checkoutId={typeof compra === "string" ? compra : undefined} />
    </AppShell>
  );
}
