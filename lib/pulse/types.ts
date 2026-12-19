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

/** What the linked page is. Recorded only from the page itself, never guessed. */
export type SourceType =
  | "news-report"
  | "official-page"
  | "official-document"
  | "press-release"
  | "statement"
  | "research-paper"
  | "court-ruling"
  | "data"
  | "reference";

/**
 * primary: the original report or document; secondary: an independent report on it;
 * background: reference reading such as Wikipedia, never shown as an original source.
 */
export type SourceRole = "primary" | "secondary" | "background";

/** verified: opened and read on `checked.on`; unverified: not checked yet; unreachable: checked, could not be read. */
export type Verification = "verified" | "unverified" | "unreachable";

export type PublisherType =
  | "news-agency"
  | "newspaper"
  | "broadcaster"
  | "magazine"
  | "digital-news"
  | "public-body"
  | "intergovernmental"
  | "research"
  | "journal"
  | "university"
  | "company"
  | "sports-body"
  | "reference"
  | "other";

export interface Publisher {
  name: string;
  type: PublisherType;
  homepage?: string;
  /** ISO code of the publisher's home country, when it has one. */
  country?: string;
}

export interface SourceLink {
  /** Publisher or site name exactly as shown to the reader. */
  publisher: string;
  url: string;
  kind: SourceKind;
  publisherType?: PublisherType;
  /** Missing on older records: then a `reference` link is background and anything else primary. */
  role?: SourceRole;
  sourceType?: SourceType;
  /** Headline or title exactly as printed on the page; only recorded once the page has been read. */
  headline?: string;
  /** Only when the page names one. */
  author?: string;
  /** Publication date as printed, only as precise as the page gives it. */
  published?: FuzzyDate;
  /** Missing means unverified. Only a real check (http or browser) can set `verified`. */
  verification?: Verification;
  checked?: { on: string; method: "http" | "browser" };
}

/** A story's sources: verified when every original source was checked; none checked → needs verification. */
export type SourceStatus = "verified" | "partly-verified" | "needs-verification";

/** A continent ("asia", "europe", …, "antarctica") or a UN M49 subregion ("southern-asia", …). */
export type RegionId = string;

export interface Region {
  id: RegionId;
  name: string;
  blurb: string;
  /** continent (the default) or subregion (inside `parent`, a continent). */
  kind?: "continent" | "subregion";
  parent?: RegionId;
}

export interface Country {
  code: string; // ISO 3166-1 alpha-2 (or "EU" for the European Union, "SU" for the Soviet Union)
  name: string;
  /** The continent. */
  region: RegionId;
  /** UN M49 subregion, if it has one. */
  subregion?: RegionId;
  alpha3?: string;
  m49?: string;
  /** As given in ISO 3166-1. Not set for EU / SU. */
  independent?: boolean;
  /** Only for entries that are not ISO 3166-1 countries or areas. */
  kind?: "supranational" | "historical";
  /** Other names a search may use (official and common names). */
  aliases?: string[];
}

/** A place below the country: a state or province, a city, a site, a natural feature or an area. */
export interface Place {
  id: string;
  name: string;
  kind: "state" | "city" | "site" | "landmark" | "area";
  /** What the country calls it, for a state ("State", "Province", "Union territory", …). */
  label?: string;
  /** Country code. */
  country: string;
  /** The place it is in (a city's state), if recorded. */
  parent?: string;
  /** ISO 3166-2 code, for a first-level subdivision (or a city that is one). */
  isoCode?: string;
  /** Degrees. Only when documented; never guessed. */
  lat?: number;
  lon?: number;
  aliases?: string[];
}

/** An international organisation (UN agencies, alliances, blocs, courts, scientific and sports bodies). */
export interface Organisation {
  id: string;
  name: string;
  acronym?: string;
  kind: string;
  aliases?: string[];
}

export interface Category {
  slug: string;
  name: string;
  short: string;
  description: string;
  /** Related categories, for "discover related topics". */
  related: string[];
  /** Set on a subcategory: the slug of the category it belongs to (any depth). */
  parent?: string;
}

/** An older or alternative slug that still works and means `to`. */
export interface CategoryAlias {
  alias: string;
  to: string;
}

/** One story as shown in the feeds: a short factual summary that links to original reporting. */
export interface Story {
  id: string;
  headline: string;
  /** Short original summary (never copied article text). */
  summary: string;
  /** Primary category: one top-level Category.slug. */
  category: string;
  /** Other top-level categories the story also belongs to. */
  secondary?: string[];
  /** Subcategory slugs (each has a `parent`). */
  subcategories?: string[];
  countries: string[]; // Country.code
  /** Places (Place.id) the story happened at or is about, most specific first. */
  places?: string[];
  /** International organisations (Organisation.id) the story names. */
  organisations?: string[];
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
  /** False when no event date is known and `date` only repeats the day it was published. */
  eventDated?: boolean;
  /** Set when the story was brought in to answer a historical search (the search's request id). */
  discoveryId?: number;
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
  /** Matches the primary or a secondary category, or a subcategory of it. Old slugs (aliases) work. */
  category?: string;
  /** Matches one subcategory (or anything below it). */
  subcategory?: string;
  /** A continent or a subregion. */
  region?: RegionId;
  country?: string;
  /** A place, or anything inside it (a state matches its cities). */
  place?: string;
  organisation?: string;
  /** Publisher name (any case). */
  publisher?: string;
  /** The story's source status. */
  verification?: SourceStatus;
  /** Inclusive ISO dates (YYYY-MM-DD). */
  from?: string;
  to?: string;
  sort?: "newest" | "oldest" | "significance";
  limit?: number;
}

export interface SearchSuggestion {
  kind: "story" | "country" | "region" | "place" | "organisation" | "category" | "topic" | "event";
  label: string;
  /** Where choosing it leads. */
  target: { view: string; params?: Record<string, string> };
}
