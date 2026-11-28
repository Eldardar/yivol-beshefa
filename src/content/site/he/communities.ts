import type { Community } from "../types";

// No community details have been supplied yet. This single placeholder entry demonstrates the community-page
// template; replace it with real communities (name, region, coordinates, crops, photos, open positions).
// Nothing here may describe a real place until the team provides the details.
export const communities: Community[] = [
  {
    slug: "example",
    name: "קהילה לדוגמה",
    placeholder: true,
    tagline: "[משפט אחד שמתאר את האופי של הקהילה]",
    description:
      "[תיאור הקהילה: איפה היא נמצאת, מי חי בה, איך נראה בה יום רגיל ומה מייחד אותה. שתיים עד ארבע פסקאות קצרות, בגוף ראשון רבים.]",
    crops: ["[גידול ראשי]", "[גידול נוסף]"],
    seasons: "[חודשי הפעילות ועונות השיא בקטיף]",
    accommodation: "[סוג הלינה: חדרים, אוהלים, מבנים משותפים; מה כלול ומה כדאי להביא]",
    lifestyle: "[ארוחות משותפות, ערבי מוזיקה, סדנאות, טיולים באזור: מה באמת קורה כאן אחרי העבודה]",
    positions: [
      { title: "[תפקיד: למשל צוות קטיף]", period: "[תקופה]", description: "[מה העבודה כוללת ולמי היא מתאימה]" },
    ],
    photos: [
      { alt: "נוף הקהילה", brief: "נוף רחב של המטעים או השדות סביב הקהילה, באור של שעת בוקר מוקדמת", tone: "forest" },
      { alt: "מגורי הקהילה", brief: "מבני המגורים והמרחב המשותף, עם אנשים בתוכם", tone: "earth" },
      { alt: "ארוחה משותפת", brief: "שולחן ארוך בחוץ, ארוחת ערב משותפת אחרי יום עבודה", tone: "terracotta" },
    ],
  },
];
