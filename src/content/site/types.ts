// Content models for the public website. They mirror what a CMS would hold, so the files under
// src/content/site/<locale>/ can later be replaced by CMS or database queries with the same shapes.
// Anything marked `placeholder: true` is a stand-in for missing business information and is labelled as such on the page.

export type Locale = "he" | "en";

export type PhotoTone = "forest" | "olive" | "earth" | "terracotta" | "harvest" | "sand" | "dusk";

/** A photograph slot. Without `src` it renders as a labelled placeholder describing the shot to take. */
export type Photo = {
  src?: string;
  alt: string;
  /** What the real photograph should show; displayed on the placeholder. */
  brief: string;
  tone?: PhotoTone;
};

export type NavItem = { href: string; label: string };

/** North-to-south latitude bands; the map is an abstract strip, it does not draw borders. */
export type RegionKey = "upper-galilee" | "valleys" | "coast" | "center" | "lachish" | "negev" | "arava";

export type Region = { key: RegionKey; name: string; /** Approximate latitude band, north edge first. */ lat: [number, number] };

export type Position = { title: string; period: string; description: string };

export type Community = {
  slug: string;
  name: string;
  placeholder: boolean;
  region?: RegionKey;
  coordinates?: { lat: number; lng: number };
  tagline: string;
  description: string;
  crops: string[];
  seasons: string;
  accommodation: string;
  lifestyle: string;
  positions: Position[];
  photos: Photo[];
};

export type JournalCategory = "community" | "agriculture" | "farmers" | "season" | "food" | "technology" | "experiences";

export type ArticleBlock =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "quote"; text: string; cite?: string }
  | { type: "photo"; photo: Photo; caption?: string };

export type JournalEntry = {
  slug: string;
  title: string;
  dek: string;
  category: JournalCategory;
  /** ISO date; omitted for drafts. */
  date?: string;
  author?: string;
  readingMinutes?: number;
  cover: Photo;
  body: ArticleBlock[];
  placeholder: boolean;
};

export type ExperienceKind = "hospitality" | "agri" | "gathering" | "music" | "workshop" | "celebration" | "retreat";

export type Experience = { kind: ExperienceKind; title: string; description: string; photo: Photo };

/** A dated event. The list is empty until real events exist; the page shows an empty state. */
export type SiteEvent = { slug: string; title: string; date: string; community?: string; description: string; registration: "open" | "soon" | "closed" };

/** live = in use today; pilot = being tested in the field; concept = a direction, not a product. */
export type InitiativeStatus = "live" | "pilot" | "concept";

export type TechInitiative = { title: string; status: InitiativeStatus; description: string; points: string[] };

export type InquiryKind = "join" | "farmer" | "contact";
export type ContactTopic = "member" | "farmer" | "guest" | "partner" | "general";
