import { CATEGORIES, CATEGORY_ALIASES } from "./categories.ts";
import { DEMO_EVENTS, DEMO_STORIES } from "./demoStories.ts";
import { COUNTRIES, REGIONS_ALL } from "./geography.ts";
import { ORGANISATIONS } from "./organisations.ts";
import { PLACES } from "./places.ts";
import { PUBLISHERS } from "./publishers.ts";

/** Curated seed for the backend (see scripts/export-pulse-seed.mjs). */
export function buildSeed() {
  return {
    version: 4,
    note: "Curated historical records shown as demonstration data. Generated from lib/pulse/data — do not edit by hand.",
    regions: REGIONS_ALL,
    countries: COUNTRIES,
    places: PLACES,
    organisations: ORGANISATIONS,
    publishers: PUBLISHERS,
    categories: CATEGORIES,
    categoryAliases: CATEGORY_ALIASES,
    stories: DEMO_STORIES,
    events: DEMO_EVENTS,
  };
}
