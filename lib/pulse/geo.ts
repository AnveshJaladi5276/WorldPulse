import { COUNTRIES, REGIONS_ALL } from "./data/geography";
import { ORGANISATIONS } from "./data/organisations";
import { PLACES } from "./data/places";
import type { Country, Organisation, Place, Region, Story } from "./types";

/**
 * Geography as data: continents and subregions, countries and areas, places (states, cities, sites)
 * and international organisations. Built from the API's taxonomy in live mode (so places and
 * organisations added by ingestion appear), from the bundled seed otherwise.
 */
export interface Geography {
  continents: Region[];
  /** Subregions of a continent (all subregions without an argument). */
  subregions(continent?: string): Region[];
  region(id: string): Region | undefined;
  countries: Country[];
  country(code: string): Country | undefined;
  countryName(code: string): string;
  /** Countries in a continent or a subregion. */
  countriesIn(region: string): Country[];
  /** A country code from a code, an alpha-3 code, a name or an alias ("Korea, Republic of" → KR). */
  resolveCountry(text: string): string | undefined;
  places: Place[];
  place(id: string): Place | undefined;
  /** Places in a country, states first, then by name. */
  placesIn(country: string): Place[];
  /** "Cannes, Provence-Alpes-Côte d'Azur" style label (the place and its parents). */
  placeLabel(id: string): string;
  organisations: Organisation[];
  organisation(id: string): Organisation | undefined;
  /** An organisation id from an id, an acronym, a name or an alias. */
  resolveOrganisation(text: string): string | undefined;
  /** Continents and subregions a story is in. */
  regionsOf(story: Pick<Story, "countries">): Set<string>;
  /** A story's places and every place they are inside (a Cannes story is also in its region). */
  placesOf(story: Pick<Story, "places">): Set<string>;
}

const fold = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[.,'’]/g, "").replace(/\s+/g, " ").trim();

export function createGeography(data: { regions: Region[]; countries: Country[]; places?: Place[]; organisations?: Organisation[] }): Geography {
  const regions = data.regions;
  const regionById = new Map(regions.map((r) => [r.id, r]));
  const countries = [...data.countries].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const byCode = new Map(countries.map((c) => [c.code, c]));
  const countryKey = new Map<string, string>();
  for (const c of countries)
    for (const k of [c.code, c.alpha3, c.name, ...(c.aliases ?? [])]) if (k && !countryKey.has(fold(k))) countryKey.set(fold(k), c.code);
  const places = data.places ?? [];
  const placeById = new Map(places.map((p) => [p.id, p]));
  const orgs = data.organisations ?? [];
  const orgById = new Map(orgs.map((o) => [o.id, o]));
  const orgKey = new Map<string, string>();
  for (const o of orgs) for (const k of [o.id, o.acronym, o.name, ...(o.aliases ?? [])]) if (k && !orgKey.has(fold(k))) orgKey.set(fold(k), o.id);

  const chain = (id: string): Place[] => {
    const out: Place[] = [];
    let p = placeById.get(id);
    for (let guard = 0; p && guard < 8; guard++) {
      out.push(p);
      p = p.parent ? placeById.get(p.parent) : undefined;
    }
    return out;
  };

  return {
    continents: regions.filter((r) => (r.kind ?? "continent") === "continent"),
    subregions: (continent) => regions.filter((r) => r.kind === "subregion" && (!continent || r.parent === continent)),
    region: (id) => regionById.get(id),
    countries,
    country: (code) => byCode.get(code),
    countryName: (code) => byCode.get(code)?.name ?? code,
    countriesIn: (region) => countries.filter((c) => c.region === region || c.subregion === region),
    resolveCountry: (text) => countryKey.get(fold(text)),
    places,
    place: (id) => placeById.get(id),
    placesIn: (country) =>
      places
        .filter((p) => p.country === country)
        .sort((a, b) => Number(a.kind !== "state") - Number(b.kind !== "state") || a.name.localeCompare(b.name, "en")),
    placeLabel: (id) => chain(id).map((p) => p.name).join(", ") || id,
    organisations: orgs,
    organisation: (id) => orgById.get(id),
    resolveOrganisation: (text) => orgKey.get(fold(text)),
    regionsOf: (story) => {
      const out = new Set<string>();
      for (const code of story.countries) {
        const c = byCode.get(code);
        if (c) out.add(c.region);
        if (c?.subregion) out.add(c.subregion);
      }
      return out;
    },
    placesOf: (story) => new Set((story.places ?? []).flatMap((id) => [id, ...chain(id).slice(1).map((p) => p.id)])),
  };
}

export const DEFAULT_GEOGRAPHY = createGeography({ regions: REGIONS_ALL, countries: COUNTRIES, places: PLACES, organisations: ORGANISATIONS });
