import { AppShell } from "@/components/nav";
import { HarvestMap, type MapField } from "@/components/harvest-map";
import { db, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function HarvestMapPage() {
  const user = await requireAdmin();
  const fields = db().prepare(`
    SELECT p.id, p.name, p.fruit_type, p.fruit_subtype, p.size, p.location, p.latitude, p.longitude, f.id AS farm_id, f.name AS farm_name
    FROM plantation_fields p JOIN farms f ON f.id = p.farm_id
    WHERE p.active = 1 AND f.active = 1
    ORDER BY f.name, p.name
  `).all() as MapField[];

  return (
    <AppShell user={user}>
      <h1>מפת הקטיף</h1>
      <HarvestMap fields={fields} />
    </AppShell>
  );
}
