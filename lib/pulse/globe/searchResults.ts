import { PLACES, placeNamed, placeOfStory } from "../data/places";
import type { NewsService } from "../newsService";
import type { RegionId, Story } from "../types";
import { countryPoint } from "./countryPoints";

export interface GlobeHit {
  /** Unique pin key: the place id, or the country code when the story has no known place. */
  key: string;
  /** Country code of the pin. */
  code: string;
  /** Name of the exact place, when the pin is on one (else the pin is on the country). */
  place?: string;
  lat: number;
  lon: number;
  story: Story;
}

/** Where a story's pin goes: the place it happened at, else the middle of its (first mappable) country. */
export function pinFor(story: Story, inCountry?: string): GlobeHit | null {
  const p = placeOfStory(story);
  if (p && (!inCountry || p.country === inCountry)) return { key: p.id, code: p.country, place: p.name, lat: p.lat, lon: p.lon, story };
  const code = inCountry && countryPoint(inCountry) ? inCountry : story.countries.find((c) => countryPoint(c));
  if (!code) return null;
  const [lat, lon] = countryPoint(code)!;
  return { key: code, code, lat, lon, story };
}

/**
 * What a search shows on the globe: the best-matching story that has a place on the map, and one
 * story for each other pin among the matches (best first, at most `maxOthers`).
 * `results` must already be in best-first order. `inCountry` keeps every pin inside one country.
 */
export function globeHits(results: Story[], maxOthers = 6, inCountry?: string): { top: GlobeHit | null; others: GlobeHit[]; placed: number; all: GlobeHit[] } {
  const hits = results.map((s) => pinFor(s, inCountry)).filter((h): h is GlobeHit => h !== null);
  if (!hits.length) return { top: null, others: [], placed: 0, all: [] };
  const [top, ...rest] = hits;
  const seen = new Set([top.key]);
  const others: GlobeHit[] = [];
  for (const h of rest) {
    if (seen.has(h.key)) continue;
    seen.add(h.key);
    others.push(h);
    if (others.length >= maxOthers) break;
  }
  return { top, others, placed: hits.length, all: hits };
}

/** What was searched: free text, or a suggestion that was picked (country, category or story). */
export interface GlobeSearchRequest {
  q?: string;
  country?: string;
  category?: string;
  subcategory?: string;
  organisation?: string;
  storyId?: string;
}

export interface ResolvedSearch {
  /** Shown on the card ("8 stories match “India”"). */
  label: string;
  top: GlobeHit | null;
  others: GlobeHit[];
  /** Every match that has a pin, best first (several can share one pin). */
  all: GlobeHit[];
  /** How many stories match in all (also those with no place on the map). */
  total: number;
  /** Where "All results" goes. */
  explore: Record<string, string>;
  /**
   * "place": the search is about somewhere, so Earth stops there and the story pops out of a pin.
   * "news": it is not (a topic, a headline, a date), so Earth spins, vanishes and `results` pop up.
   */
  mode: "place" | "news";
  /** The matching stories, best first. */
  results: Story[];
  /** False when nothing matched everything typed and these are the closest stories. */
  exact: boolean;
}

const fold = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/**
 * Turns a search into what the globe shows:
 * - a picked story → that story, at its place;
 * - a search naming a place ("Cannes", "Kennedy Space Center") → the stories that happened there
 *   first, then other matches for the words;
 * - a search naming (or picking) a country → that country's stories, mainly-about-it first, pinned
 *   at their places inside it;
 * - a search naming a region ("Europe") → that region's stories;
 * - words that include a country or place ("India elections") → the matches there;
 * - anything else (a topic, a headline, a date) → not a place: the news itself, without the globe.
 */
export function resolveSearch(
  service: Pick<NewsService, "query" | "search" | "story">,
  req: GlobeSearchRequest,
  countries: { code: string; name: string }[],
  categoryLabel: (slug: string) => string,
  regions: { id: RegionId; name: string }[] = [],
): ResolvedSearch {
  const q = (req.q ?? "").trim();

  if (req.storyId) {
    const story = service.story(req.storyId);
    const top = story ? pinFor(story) : null;
    if (!story) return { label: q, top: null, others: [], all: [], total: 0, explore: { q }, mode: "news", results: [], exact: true };
    return { label: q || story.headline, top, others: [], all: top ? [top] : [], total: 1, explore: q ? { q } : {}, mode: top ? "place" : "news", results: [story], exact: true };
  }

  const place = !req.country && !req.category && q ? placeNamed(q) : undefined;
  if (place) {
    const everything = service.query({ sort: "significance" });
    const there = everything.filter((s) => placeOfStory(s)?.id === place.id);
    const words = service.query({ text: q, sort: "significance" }).filter((s) => !there.includes(s));
    const results = [...there, ...words];
    const { top, others, all } = globeHits(results);
    // Nothing happened exactly there: still go to the place, with what matches its name.
    const at = top && top.key === place.id ? top : top ? { ...top, key: place.id, code: place.country, place: place.name, lat: place.lat, lon: place.lon } : null;
    return { label: place.name, top: at, others: others.filter((o) => o.key !== place.id), all: at ? [at, ...all.slice(1)] : all, total: results.length, explore: { q: place.name }, mode: at || !results.length ? "place" : "news", results, exact: true };
  }

  const named = req.country ?? (q ? countries.find((c) => fold(c.name) === fold(q) || c.code.toLowerCase() === fold(q))?.code : undefined);
  if (named && countryPoint(named)) {
    // Stories mainly about this country first (it is listed first), then those it is part of.
    const inIt = service.query({ country: named, sort: "significance" });
    const results = [...inIt.filter((s) => s.countries[0] === named), ...inIt.filter((s) => s.countries[0] !== named)];
    const label = countries.find((c) => c.code === named)?.name ?? named;
    const { top, others, all } = globeHits(results, 6, named);
    return { label, top, others, all, total: results.length, explore: { country: named }, mode: "place", results, exact: true };
  }

  const region = !req.category && q ? regions.find((r) => fold(r.name) === fold(q) || r.id === fold(q)) : undefined;
  if (region) {
    const results = service.query({ region: region.id, sort: "significance" });
    const { top, others, all } = globeHits(results);
    return { label: region.name, top, others, all, total: results.length, explore: { region: region.id }, mode: top || !results.length ? "place" : "news", results, exact: true };
  }

  if (req.category || req.organisation) {
    const picked = { category: req.category, subcategory: req.subcategory, organisation: req.organisation };
    const results = service.query(picked);
    const explore = Object.fromEntries(Object.entries(picked).filter(([, v]) => v)) as Record<string, string>;
    return { label: q || categoryLabel(req.subcategory ?? req.category ?? ""), ...globeHits(results), total: results.length, explore, mode: "news", results, exact: true };
  }

  const { stories, exact } = service.search(q);
  const codes = exact ? countriesIn(q, countries) : new Set<string>();
  const there = stories.filter((s) => s.countries.some((c) => codes.has(c)));
  const results = [...there, ...stories.filter((s) => !there.includes(s))];
  const { top, others, all } = globeHits(results);
  return { label: q, top, others, all, total: results.length, explore: { q }, mode: top && codes.has(top.code) ? "place" : "news", results, exact };
}

/** Countries a longer search mentions, by their own name or by a place in them ("Paris Agreement" → FR). */
function countriesIn(q: string, countries: { code: string; name: string }[]): Set<string> {
  const words = (s: string) => ` ${fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const text = words(q);
  const named = [...countries, ...PLACES.map((p) => ({ code: p.country, name: p.name }))];
  return new Set(named.filter((c) => text.includes(words(c.name))).map((c) => c.code));
}
