import { preconnect } from "react-dom";
import { AppShell } from "@/components/nav";
import { HarvestMap, type MapField, type MapVillage } from "@/components/harvest-map";
import { db, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

// The map component loads its tiles from this host (see TILE_URL there)
const TILE_HOST = "https://server.arcgisonline.com";

export default async function HarvestMapPage() {
  const user = await requireAdmin();
  // Open the connections to the tile servers while the page is still loading
  preconnect(TILE_HOST);
  const database = db();
  const fields = database.prepare(`
    SELECT p.id, p.name, p.fruit_type, p.fruit_subtype, p.size, p.location, p.latitude, p.longitude, f.id AS farm_id, f.name AS farm_name
    FROM plantation_fields p JOIN farms f ON f.id = p.farm_id
    WHERE p.active = 1 AND f.active = 1
    ORDER BY f.name, p.name
  `).all() as MapField[];
  const villages = database.prepare("SELECT id, name, description, location, latitude, longitude FROM villages WHERE active = 1 ORDER BY name").all() as MapVillage[];

  return (
    <AppShell user={user}>
      <h1>מפת הקטיף</h1>
      <HarvestMap fields={fields} villages={villages} />
    </AppShell>
  );
}
