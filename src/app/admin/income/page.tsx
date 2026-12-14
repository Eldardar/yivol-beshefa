import { AppShell } from "@/components/nav";
import { requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function Income() {
  const user = await requireAdmin();
  return (
    <AppShell user={user}>
      <h1>הכנסות</h1>
    </AppShell>
  );
}
