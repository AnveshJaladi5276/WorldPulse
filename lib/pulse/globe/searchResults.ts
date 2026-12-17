import { placeNamed, placeOfStory } from "../data/places";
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
 * - anything else → matches ranked by significance.
 */
export function resolveSearch(
  service: Pick<NewsService, "query" | "story">,
  req: GlobeSearchRequest,
  countries: { code: string; name: string }[],
  categoryLabel: (slug: string) => string,
  regions: { id: RegionId; name: string }[] = [],
): ResolvedSearch {
  const q = (req.q ?? "").trim();

  if (req.storyId) {
    const story = service.story(req.storyId);
    const top = story ? pinFor(story) : null;
    if (!story) return { label: q, top: null, others: [], all: [], total: 0, explore: { q } };
    return { label: q || story.headline, top, others: [], all: top ? [top] : [], total: 1, explore: q ? { q } : {} };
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
    return { label: place.name, top: at, others: others.filter((o) => o.key !== place.id), all: at ? [at, ...all.slice(1)] : all, total: results.length, explore: { q: place.name } };
  }

  const named = req.country ?? (q ? countries.find((c) => fold(c.name) === fold(q) || c.code.toLowerCase() === fold(q))?.code : undefined);
  if (named && countryPoint(named)) {
    // Stories mainly about this country first (it is listed first), then those it is part of.
    const inIt = service.query({ country: named, sort: "significance" });
    const results = [...inIt.filter((s) => s.countries[0] === named), ...inIt.filter((s) => s.countries[0] !== named)];
    const label = countries.find((c) => c.code === named)?.name ?? named;
    const { top, others, all } = globeHits(results, 6, named);
    return { label, top, others, all, total: results.length, explore: { country: named } };
  }

  const region = !req.category && q ? regions.find((r) => fold(r.name) === fold(q) || r.id === fold(q)) : undefined;
  if (region) {
    const results = service.query({ region: region.id, sort: "significance" });
    const { top, others, all } = globeHits(results);
    return { label: region.name, top, others, all, total: results.length, explore: { region: region.id } };
  }

  const results = req.category ? service.query({ category: req.category, sort: "significance" }) : service.query({ text: q, sort: "significance" });
  const { top, others, all } = globeHits(results);
  const label = req.category ? categoryLabel(req.category) : q;
  return { label, top, others, all, total: results.length, explore: req.category ? { category: req.category } : { q } };
}
