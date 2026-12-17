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
