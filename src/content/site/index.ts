import type { Locale } from "./types";
import * as common from "./he/common";
import { communities } from "./he/communities";
import { journal, journalCategories } from "./he/journal";
import { events, experienceKinds, experiences, initiatives } from "./he/offerings";
import * as pages from "./he/pages";
import { forms } from "./he/forms";

const he = { ...common, ...pages, communities, journal, journalCategories, events, experienceKinds, experiences, initiatives, forms, locale: "he" as const, dir: "rtl" as const };

export type SiteContent = typeof he;

// Only Hebrew exists today. An English edition adds src/content/site/en/* with the same shapes
// (the SiteContent type enforces it) and registers it here.
const editions: Record<Locale, SiteContent | undefined> = { he, en: undefined };

export function siteContent(locale: Locale = "he"): SiteContent {
  return editions[locale] ?? he;
}

export function findCommunity(slug: string, locale: Locale = "he") {
  return siteContent(locale).communities.find(community => community.slug === slug);
}

export function findJournalEntry(slug: string, locale: Locale = "he") {
  return siteContent(locale).journal.find(entry => entry.slug === slug);
}

export * from "./types";
