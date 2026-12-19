import type { Country, Region, RegionId } from "../types";
import { SUBREGIONS, WORLD_COUNTRIES } from "./worldCountries.ts";

/** The continents. Subregions (UN M49) are in SUBREGIONS and REGIONS_ALL. */
export const REGIONS: Region[] = [
  { id: "asia", name: "Asia", blurb: "From the Middle East to the Pacific rim", kind: "continent" },
  { id: "europe", name: "Europe", blurb: "The European Union, the UK and beyond", kind: "continent" },
  { id: "africa", name: "Africa", blurb: "Fifty-four countries, one continent", kind: "continent" },
  { id: "north-america", name: "North America", blurb: "Canada, the US, Mexico, Central America and the Caribbean", kind: "continent" },
  { id: "south-america", name: "South America", blurb: "From the Andes to the Amazon", kind: "continent" },
  { id: "oceania", name: "Oceania", blurb: "Australia, New Zealand and the Pacific islands", kind: "continent" },
  { id: "antarctica", name: "Antarctica", blurb: "The southern polar continent", kind: "continent" },
];

export { SUBREGIONS };

/** Continents, then subregions. */
export const REGIONS_ALL: Region[] = [...REGIONS, ...SUBREGIONS];

/** Entries that are not ISO 3166-1 countries but appear in stories. */
const SPECIAL: Country[] = [
  { code: "EU", name: "European Union", region: "europe", kind: "supranational" },
  { code: "SU", name: "Soviet Union (historical)", region: "europe", kind: "historical", aliases: ["USSR", "Soviet Union"] },
];

/**
 * Names people type that the reference tables don't have. Only names of the whole country: "Scotland"
 * would find stories about anywhere in the UK. Names shared by several places are in ambiguous.ts.
 */
const EVERYDAY_NAMES: Record<string, string[]> = {
  AE: ["UAE", "Emirates"],
  BA: ["Bosnia"],
  CD: ["DRC", "Congo-Kinshasa"],
  CG: ["Congo-Brazzaville"],
  CI: ["Ivory Coast"],
  CV: ["Cabo Verde"],
  CZ: ["Czech Republic"],
  EU: ["EU"],
  GB: ["UK", "Britain", "Great Britain"],
  KP: ["DPRK"],
  KR: ["ROK"],
  MK: ["Macedonia"],
  MM: ["Burma"],
  NL: ["Holland"],
  SA: ["KSA"],
  SZ: ["Swaziland"],
  TL: ["East Timor"],
  TR: ["Turkey"],
  US: ["US", "USA"],
  VA: ["Vatican"],
};
const withEverydayNames = (c: Country): Country => {
  const known = [c.name, ...(c.aliases ?? [])];
  const extra = (EVERYDAY_NAMES[c.code] ?? []).filter((n) => !known.includes(n));
  return extra.length ? { ...c, aliases: [...(c.aliases ?? []), ...extra] } : c;
};

/** Every ISO 3166-1 country and area (UN M49 regions), plus the EU and the Soviet Union; by name. */
export const COUNTRIES: Country[] = [...WORLD_COUNTRIES, ...SPECIAL].map(withEverydayNames).sort((a, b) => a.name.localeCompare(b.name, "en"));

export const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
export const REGION_BY_ID = new Map(REGIONS_ALL.map((r) => [r.id, r]));

export function countryName(code: string) {
  return COUNTRY_BY_CODE.get(code)?.name ?? code;
}

/** Countries in a continent or a subregion. */
export function countriesIn(region: RegionId, countries: Country[] = COUNTRIES) {
  return countries.filter((c) => c.region === region || c.subregion === region);
}
