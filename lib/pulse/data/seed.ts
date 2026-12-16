import { CATEGORIES } from "./categories.ts";
import { DEMO_EVENTS, DEMO_STORIES } from "./demoStories.ts";
import { COUNTRIES, REGIONS } from "./geography.ts";

/** Curated seed for the backend (see scripts/export-pulse-seed.mjs). */
export function buildSeed() {
  return {
    version: 1,
    note: "Curated historical records shown as demonstration data. Generated from lib/pulse/data — do not edit by hand.",
    regions: REGIONS,
    countries: COUNTRIES,
    categories: CATEGORIES,
    stories: DEMO_STORIES,
    events: DEMO_EVENTS,
  };
}
