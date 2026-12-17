import type { NewsService } from "../newsService";
import type { Story } from "../types";
import { countryPoint } from "./countryPoints";

export interface GlobeHit {
  /** Country code the pin goes on. */
  code: string;
  story: Story;
}

/**
 * What a search shows on the globe: the best-matching story that has a place on the map, and one
 * story for each other country among the matches (best first, at most `maxOthers`).
 * `results` must already be in best-first order.
 */
export function globeHits(results: Story[], maxOthers = 6): { top: GlobeHit | null; others: GlobeHit[]; placed: number } {
  const placed = results.filter((s) => s.countries.some((c) => countryPoint(c)));
  if (!placed.length) return { top: null, others: [], placed: 0 };
  const placeOf = (s: Story) => s.countries.find((c) => countryPoint(c))!;
  const top = { code: placeOf(placed[0]), story: placed[0] };
  const seen = new Set([top.code]);
  const others: GlobeHit[] = [];
  for (const s of placed.slice(1)) {
    const code = placeOf(s);
    if (seen.has(code)) continue;
    seen.add(code);
    others.push({ code, story: s });
    if (others.length >= maxOthers) break;
  }
  return { top, others, placed: placed.length };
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
  /** How many stories match in all (also those with no place on the map). */
  total: number;
  /** Where "All results" goes. */
  explore: Record<string, string>;
}

const fold = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/**
 * Turns a search into what the globe shows. A search that names a country (or picks one) lands on
 * that country; a picked story lands on that story; anything else is ranked by significance.
 */
export function resolveSearch(
  service: Pick<NewsService, "query" | "story">,
  req: GlobeSearchRequest,
  countries: { code: string; name: string }[],
  categoryLabel: (slug: string) => string,
): ResolvedSearch {
  const q = (req.q ?? "").trim();
  const named = req.country ?? (q ? countries.find((c) => fold(c.name) === fold(q) || c.code.toLowerCase() === fold(q))?.code : undefined);

  if (req.storyId) {
    const story = service.story(req.storyId);
    if (!story) return { label: q, top: null, others: [], total: 0, explore: { q } };
    const { top } = globeHits([story]);
    return { label: q || story.headline, top, others: [], total: 1, explore: q ? { q } : {} };
  }

  if (named && countryPoint(named)) {
    // Stories mainly about this country first (it is listed first), then those it is part of.
    const all = service.query({ country: named, sort: "significance" });
    const results = [...all.filter((s) => s.countries[0] === named), ...all.filter((s) => s.countries[0] !== named)];
    const label = countries.find((c) => c.code === named)?.name ?? named;
    const top = results.length ? { code: named, story: results[0] } : null;
    return { label, top, others: [], total: results.length, explore: { country: named } };
  }

  const results = req.category ? service.query({ category: req.category, sort: "significance" }) : service.query({ text: q, sort: "significance" });
  const { top, others } = globeHits(results);
  const label = req.category ? categoryLabel(req.category) : q;
  return { label, top, others, total: results.length, explore: req.category ? { category: req.category } : { q } };
}
