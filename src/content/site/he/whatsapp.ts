// Copy for the floating WhatsApp button: the per-page opening message and the short questionnaire
// whose answers become the first message of the chat. Nothing here is stored; it only shapes the text
// the visitor sends from their own WhatsApp.

/** In the order the questionnaire shows them. */
export const whatsAppTopics = ["work", "farmer", "partner", "products", "guest", "general"] as const;
export type WhatsAppTopic = (typeof whatsAppTopics)[number];

/** Site sections, keyed by the first path segment ("" is the home page). */
export type WhatsAppPage = "" | "story" | "communities" | "farmers" | "technology" | "experiences" | "join" | "contact";

export const whatsapp = {
  number: "972533003944",
  label: "שלחו לנו הודעה בוואטסאפ",

  /** Opening line when the visitor skips the questions; `{community}` is filled on a community page. */
  pageMessages: {
    "": "שלום, הגעתי מהאתר של יבול בשפע ואשמח לשמוע עוד.",
    story: "שלום, קראתי את הסיפור שלכם באתר ואשמח לשמוע עוד.",
    communities: "שלום, אני מתעניין/ת בקהילות עובדי האדמה ואשמח לשמוע עוד.",
    community: "שלום, אני מתעניין/ת בקהילה {community} ואשמח לשמוע עוד.",
    farmers: "שלום, אני חקלאי/ת ואשמח לשמוע איך תוכלו לעזור למשק שלי.",
    technology: "שלום, אשמח לשמוע עוד על הטכנולוגיה שאתם מפתחים.",
    experiences: "שלום, אני מתעניין/ת באירוח הקהילתי שלכם.",
    join: "שלום, אני מתעניין/ת בהצטרפות לקהילה.",
    contact: "שלום, הגעתי מהאתר של יבול בשפע ואשמח לשמוע עוד.",
  } satisfies Record<WhatsAppPage | "community", string>,

  /** Topic preselected in the questionnaire for each section. */
  pageTopics: { communities: "work", join: "work", farmers: "farmer", technology: "partner", experiences: "guest" } as Partial<Record<WhatsAppPage, WhatsAppTopic>>,

  dialog: {
    title: "נשמח לשמוע מכם",
    intro: "כמה שאלות קצרות, והתשובות יישלחו אלינו כהודעה ראשונה בוואטסאפ.",
    close: "סגירה",
    topic: "מה מביא אתכם אלינו?",
    topics: { work: "מחפש/ת עבודה חקלאית", farmer: "חקלאי/ת שמחפש/ת עובדים מקצועיים", partner: "שיתופי פעולה", products: "מוצרים שהכנו עבורכם", guest: "אירוח", general: "משהו אחר" } satisfies Record<WhatsAppTopic, string>,
    name: "איך קוראים לכם?",
    note: "רוצים להוסיף משהו?",
    send: "המשך לוואטסאפ",
    skip: "דלגו ופתחו צ׳אט",
  },

  /** Topic-specific questions. Choice answers are sent as their label. */
  questions: {
    work: {
      role: { label: "איזו עבודה מעניינת אתכם?", multi: true, options: ["קטיף", "עבודה על טרקטור", "ניהול כפר או צוות"] },
      when: { label: "מתי תוכלו להתחיל?", type: "date" },
      duration: { label: "לכמה זמן?", options: ["כמה שבועות", "חודש עד שלושה", "שלושה עד שישה חודשים", "חצי שנה ויותר", "עוד לא יודע/ת"] },
    },
    farmer: {
      workers: { label: "אילו עובדים אתם מחפשים?", multi: true, options: ["צוות קטיף", "טרקטוריסטים", "מנהל/ת צוות", "ניהול כוח אדם מלא"] },
      location: { label: "היכן בארץ?" },
      when: { label: "מתי מתחילים?", hint: "עונה, חודש או תאריך" },
    },
    partner: {
      org: { label: "שם הארגון או החברה" },
      idea: { label: "איזה שיתוף פעולה יש לכם בראש?" },
    },
    products: {
      interest: { label: "מה מעניין אתכם?" },
    },
    guest: {
      kind: { label: "מה מעניין אתכם?", options: ["לינה בכפר", "ביקור או סיור", "אירוע קבוצתי"] },
      when: { label: "מתי?", type: "date" },
      people: { label: "כמה אנשים?" },
    },
  },

  /** Lines of the composed message. */
  message: {
    greeting: "שלום, הגעתי מהאתר של יבול בשפע.",
    page: "עמוד",
    topic: "נושא",
    name: "שם",
    note: "הערות",
  },
};
