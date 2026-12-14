import { AppShell } from "@/components/nav";
import { requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function BalanceSheet() {
  const user = await requireAdmin();
  return (
    <AppShell user={user}>
      <h1>דוח מאזן</h1>
    </AppShell>
  );
}
