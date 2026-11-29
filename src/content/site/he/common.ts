import type { NavItem, Region } from "../types";

export const nav: NavItem[] = [
  { href: "/story", label: "הסיפור שלנו" },
  { href: "/communities", label: "קהילות הקוטפים" },
  { href: "/farmers", label: "לחקלאים" },
  { href: "/technology", label: "טכנולוגיה וחדשנות" },
  { href: "/experiences", label: "חוויות ותרבות" },
];

export const ui = {
  brand: "יבול בשפע",
  skipToContent: "דלגו לתוכן",
  menu: "תפריט",
  closeMenu: "סגירת התפריט",
  join: "הצטרפו אלינו",
  contact: "צרו קשר",
  whatsapp: { number: "972533003944", label: "שלחו לנו הודעה בוואטסאפ" },
  staffLogin: "כניסת צוות",
  photoPlaceholder: "תמונה תתווסף",
  todo: "ממתין לתוכן",
  footerStatement: "חוזרים לאדמה, מסתכלים קדימה.",
  footerColumns: { explore: "האתר", join: "להצטרף", talk: "לדבר איתנו" },
  footerNote: "כל הזכויות שמורות ליבול בשפע",
  statuses: { live: "פועל היום", pilot: "בניסוי בשטח", concept: "כיוון לעתיד" },
  months: ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"],
} as const;

export const regions: Region[] = [
  { key: "upper-galilee", name: "גליל עליון וגולן", lat: [33.35, 32.95] },
  { key: "valleys", name: "גליל תחתון ועמקים", lat: [32.95, 32.45] },
  { key: "coast", name: "שרון ומישור החוף", lat: [32.45, 32.0] },
  { key: "center", name: "מרכז ושפלה", lat: [32.0, 31.6] },
  { key: "lachish", name: "לכיש ומערב הנגב", lat: [31.6, 31.2] },
  { key: "negev", name: "נגב", lat: [31.2, 30.4] },
  { key: "arava", name: "ערבה", lat: [30.4, 29.5] },
];
