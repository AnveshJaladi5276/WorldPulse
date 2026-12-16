/**
 * World Pulse news model. Mirrors the planned PostgreSQL entities (articles, events, sources,
 * categories, countries) so a real backend can replace the demo data without UI changes.
 */

export type DatePrecision = "day" | "month" | "year";

/** A date that only claims what is known: "2010-07" (month) is never shown as a specific day. */
export interface FuzzyDate {
  /** ISO date: YYYY, YYYY-MM or YYYY-MM-DD, matching `precision`. */
  value: string;
  precision: DatePrecision;
}

export type SourceKind = "reference" | "official" | "publisher";

export interface SourceLink {
  /** Publisher or site name exactly as shown to the reader. */
  publisher: string;
  url: string;
  kind: SourceKind;
}

export type RegionId = "asia" | "europe" | "africa" | "north-america" | "south-america" | "oceania";

export interface Region {
  id: RegionId;
  name: string;
  blurb: string;
}

export interface Country {
  code: string; // ISO 3166-1 alpha-2 (or "EU" for the European Union)
  name: string;
  region: RegionId;
}

export interface Category {
  slug: string;
  name: string;
  short: string;
  description: string;
  /** Related categories, for "discover related topics". */
  related: string[];
}

/** One story as shown in the feeds: a short factual summary that links to original reporting. */
export interface Story {
  id: string;
  headline: string;
  /** Short original summary (never copied article text). */
  summary: string;
  category: string; // Category.slug
  countries: string[]; // Country.code
  date: FuzzyDate; // when the event happened
  /** End of a multi-day event, same precision rules. */
  endDate?: FuzzyDate;
  sources: SourceLink[];
  topics: string[];
  /** Approved photo (lib/assets/newsImages.json id); `illustrative` when it is not of this exact moment. */
  image?: { id: string; illustrative: boolean };
  /** Editorial significance and global impact, 1–5 each (kept separate, per the brief). */
  significance: number;
  impact: number;
  /** Event cluster this story belongs to (Intelligence). */
  eventId?: string;
  /** curated = historical demonstration record; ingested = collected from a publisher by automation. */
  origin?: "curated" | "ingested";
  /** Ingested only: when the publisher published it (ISO). */
  publishedAt?: string;
  author?: string;
}

export type ClaimStatus = "verified" | "reported" | "analysis";

export interface EventPoint {
  label: string;
  date: FuzzyDate;
  storyId?: string;
}

/** A real-world development that may be covered by many stories (articles ≠ events). */
export interface PulseEvent {
  id: string;
  title: string;
  overview: string;
  category: string;
  countries: string[];
  timeline: EventPoint[];
  /** Statements, each labelled verified (in the linked sources), reported, or analysis. */
  keyPoints: { text: string; status: ClaimStatus }[];
  whyItMatters: string;
  related: string[]; // other event ids
}

export interface StoryQuery {
  text?: string;
  category?: string;
  region?: RegionId;
  country?: string;
  /** Inclusive ISO dates (YYYY-MM-DD). */
  from?: string;
  to?: string;
  sort?: "newest" | "oldest" | "significance";
  limit?: number;
}

export interface SearchSuggestion {
  kind: "story" | "country" | "category" | "topic" | "event";
  label: string;
  /** Where choosing it leads. */
  target: { view: string; params?: Record<string, string> };
}
