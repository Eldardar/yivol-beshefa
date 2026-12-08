// Farmer status shown and set on the admin farmers page.
// ACTIVE / SEASONAL both keep the farmer available for shifts (farms.active=1) and are stored in farms.farm_category;
// INACTIVE archives the farmer (farms.active=0) and keeps the category, so restoring brings it back.
export const FARM_STATUSES = ["ACTIVE", "SEASONAL", "INACTIVE"] as const;
export type FarmStatus = (typeof FARM_STATUSES)[number];
export type FarmCategory = "REGULAR" | "SEASONAL";

export const FARM_STATUS_LABEL: Record<FarmStatus, string> = {
  ACTIVE: "פעיל",
  SEASONAL: "עונתי",
  INACTIVE: "לא פעיל",
};

export function farmStatus(row: { active: number | boolean; farm_category: FarmCategory | string }): FarmStatus {
  if (!row.active) return "INACTIVE";
  return row.farm_category === "SEASONAL" ? "SEASONAL" : "ACTIVE";
}
