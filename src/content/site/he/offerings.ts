import type { Experience, ExperienceKind, SiteEvent, TechInitiative } from "../types";

export const experienceKinds: Record<ExperienceKind, string> = {
  hospitality: "אירוח כפרי",
  agri: "חוויה חקלאית",
  gathering: "מפגשי תרבות",
  music: "מוזיקה ואמנות",
  workshop: "סדנאות",
  celebration: "חגיגות קהילה",
  retreat: "ריטריטים ועונות",
};

export const experiences: Experience[] = [
  { kind: "hospitality", title: "ללון בלב השטח", description: "מגורים פשוטים ונעימים בתוך הקהילה, קרוב לשדות ולמטעים, לכמה לילות או לתקופה ארוכה יותר.", photo: { alt: "מקום לינה בקהילה", brief: "פינת לינה בקהילה בשעת בוקר, אור נכנס, בלי סידור מלאכותי", tone: "sand" } },
  { kind: "agri", title: "יום בשטח", description: "להצטרף לבוקר של קטיף, להכיר את הגידולים ואת האנשים שמגדלים אותם, ולהבין מאיפה מגיע האוכל.", photo: { alt: "ידיים קוטפות", brief: "ידיים קוטפות פרי, תקריב, אדמה ועלים בפריים", tone: "olive" } },
  { kind: "gathering", title: "מפגשי תרבות", description: "ערבים של שיחה, הרצאה, הקרנה או מעגל, במרחב הפתוח של הקהילה.", photo: { alt: "מפגש ערב", brief: "מעגל אנשים יושבים בחוץ בערב, תאורה חמה", tone: "dusk" } },
  { kind: "music", title: "מוזיקה ואמנות", description: "הופעות, ג'אמים ויצירה משותפת. הרבה מהן נולדות מתוך הקהילה עצמה.", photo: { alt: "ג'אם בקהילה", brief: "נגנים מנגנים בחוץ, קהל קטן סביבם, רגע אמיתי", tone: "terracotta" } },
  { kind: "workshop", title: "סדנאות", description: "ללמוד בידיים: מגידול ושימור ועד יצירה, בישול ומלאכות.", photo: { alt: "סדנה", brief: "סדנה בפעולה, ידיים עובדות סביב שולחן עץ", tone: "earth" } },
  { kind: "celebration", title: "חגיגות קהילה", description: "סוף עונה, חגים ושולחנות ארוכים. הרגעים שבהם כולם יושבים יחד.", photo: { alt: "שולחן חג", brief: "שולחן ארוך ערוך בחוץ, אנשים מרימים כוסית", tone: "harvest" } },
  { kind: "retreat", title: "ריטריטים ועונות", description: "פרקי זמן ארוכים יותר של עבודה, מנוחה וחיבור מחדש לטבע, ליצירה ולעצמכם.", photo: { alt: "זריחה בשדה", brief: "זריחה מעל שדה פתוח, דמות אחת קטנה בפריים", tone: "forest" } },
];

// Add real events here (or from a CMS). While empty, the experiences page shows an interest form instead.
export const events: SiteEvent[] = [];

// Statuses reflect what exists: the operations platform runs today (shifts, availability, housing, transport
// and harvest reporting are all part of it). Everything else is presented as a direction, not a product.
export const initiatives: TechInitiative[] = [
  {
    title: "ניהול צוותים ומשמרות",
    status: "live",
    description: "המערכת שבה אנחנו מנהלים את הקהילות והצוותים שלנו, מהזמינות של כל עובד ועד השיבוץ בשטח.",
    points: ["זמינות ושיבוץ משמרות", "ניהול מגורים בקהילות", "תיאום הסעות לשטח", "עדכונים והתראות לעובדים"],
  },
  {
    title: "איסוף נתוני קטיף",
    status: "live",
    description: "דיווח כמויות קטיף לפי עובד, גידול ושטח, ודוחות שעוזרים להבין מה קורה בשטח בזמן אמת.",
    points: ["דיווח קטיף יומי", "דוחות לפי חקלאי, גידול ועונה", "מעקב תפוקה לאורך זמן"],
  },
  {
    title: "תכנון תפעולי חכם",
    status: "concept",
    description: "שימוש בנתונים שנאספים כדי לתכנן מראש: כמה ידיים צריך, איפה ומתי.",
    points: ["חיזוי צורכי כוח אדם לפי עונה", "תכנון משותף עם החקלאים"],
  },
  {
    title: "אוטומציה שמקלה על הגוף",
    status: "concept",
    description: "כלים וחומרה שמורידים מהעבודה את החלקים השוחקים ביותר, כדי שאנשים יוכלו להתמקד במה שדורש עין ויד אנושית.",
    points: ["עזרים לנשיאה והובלה בשטח", "מיכון לשלבים חוזרים בקטיף"],
  },
  {
    title: "ניהול משאבים אחראי",
    status: "concept",
    description: "מדידה של מים, אדמה ופסולת, כדי לגדל יותר בלי לקחת מהאדמה יותר ממה שהיא יכולה לתת.",
    points: ["ניטור שטח", "הפחתת פחת ובזבוז"],
  },
];
