/**
 * Places below the country level: states and provinces, cities, sites, landmarks and areas.
 *
 * Only places documented for the demonstration stories are listed, plus the state or province each
 * of those cities lies in, so a filter on the state finds its cities. Nothing is guessed:
 * - coordinates (degrees) are given only for the places the stories happened at, and the globe uses
 *   them to pin a story; states have none;
 * - ISO 3166-2 codes were checked against the ISO 3166-2 tables (2026-12-17);
 * - each story place belongs to one of the story's countries (checked in places.test.ts).
 * More places arrive with ingested stories (POST /ingest/articles) and are served by the API.
 */
import type { Place } from "../types";

export type { Place };

/** First-level subdivisions (states, provinces, regions…). */
const STATES: Place[] = [
  { id: "south-holland", name: "South Holland", aliases: ["Zuid-Holland"], kind: "state", label: "Province", country: "NL", isoCode: "NL-ZH" },
  { id: "provence-alpes-cote-dazur", name: "Provence-Alpes-Côte d'Azur", aliases: ["PACA"], kind: "state", label: "Region", country: "FR", isoCode: "FR-PAC" },
  { id: "ile-de-france", name: "Île-de-France", kind: "state", label: "Region", country: "FR", isoCode: "FR-IDF" },
  { id: "uttar-pradesh", name: "Uttar Pradesh", kind: "state", label: "State", country: "IN", isoCode: "IN-UP" },
  { id: "gujarat", name: "Gujarat", kind: "state", label: "State", country: "IN", isoCode: "IN-GJ" },
  { id: "delhi", name: "Delhi", aliases: ["National Capital Territory of Delhi", "NCT of Delhi"], kind: "state", label: "Union territory", country: "IN", isoCode: "IN-DL" },
  { id: "canton-of-geneva", name: "Canton of Geneva", aliases: ["Genève"], kind: "state", label: "Canton", country: "CH", isoCode: "CH-GE" },
  { id: "california", name: "California", kind: "state", label: "State", country: "US", isoCode: "US-CA" },
  { id: "florida", name: "Florida", kind: "state", label: "State", country: "US", isoCode: "US-FL" },
  { id: "new-york-state", name: "New York State", aliases: ["New York (state)"], kind: "state", label: "State", country: "US", isoCode: "US-NY" },
  { id: "north-carolina", name: "North Carolina", aliases: ["Carolinas", "Wrightsville Beach"], kind: "state", label: "State", country: "US", isoCode: "US-NC", lat: 34.21, lon: -77.8 },
  { id: "texas", name: "Texas", kind: "state", label: "State", country: "US", isoCode: "US-TX", lat: 31.6, lon: -94.7 },
  { id: "nineveh", name: "Nineveh", aliases: ["Nīnawá", "Ninawa"], kind: "state", label: "Governorate", country: "IQ", isoCode: "IQ-NI" },
  { id: "rio-de-janeiro-state", name: "Rio de Janeiro (state)", kind: "state", label: "State", country: "BR", isoCode: "BR-RJ" },
  { id: "kyoto-prefecture", name: "Kyoto Prefecture", kind: "state", label: "Prefecture", country: "JP", isoCode: "JP-26" },
  { id: "western-cape", name: "Western Cape", kind: "state", label: "Province", country: "ZA", isoCode: "ZA-WC" },
  { id: "quebec", name: "Quebec", aliases: ["Québec"], kind: "state", label: "Province", country: "CA", isoCode: "CA-QC" },
];

/** Where the stories happened. */
const STORY_SITES: Place[] = [
  { id: "the-hague", name: "The Hague", aliases: ["Den Haag"], kind: "city", country: "NL", parent: "south-holland", lat: 52.0705, lon: 4.3007 },
  { id: "cannes", name: "Cannes", kind: "city", country: "FR", parent: "provence-alpes-cote-dazur", lat: 43.5528, lon: 7.0174 },
  { id: "paris", name: "Paris", aliases: ["Le Bourget"], kind: "city", country: "FR", parent: "ile-de-france", lat: 48.8566, lon: 2.3522 },
  { id: "kourou", name: "Kourou", aliases: ["French Guiana", "Guiana Space Centre"], kind: "city", country: "FR", lat: 5.236, lon: -52.769 },
  { id: "prayagraj", name: "Prayagraj", aliases: ["Allahabad"], kind: "city", country: "IN", parent: "uttar-pradesh", lat: 25.4358, lon: 81.8463 },
  { id: "ahmedabad", name: "Ahmedabad", kind: "city", country: "IN", parent: "gujarat", lat: 23.0225, lon: 72.5714 },
  { id: "new-delhi", name: "New Delhi", kind: "city", country: "IN", parent: "delhi", lat: 28.6139, lon: 77.209 },
  { id: "geneva", name: "Geneva", kind: "city", country: "CH", parent: "canton-of-geneva", lat: 46.2044, lon: 6.1432 },
  { id: "cern", name: "CERN", aliases: ["Large Hadron Collider", "LHC", "Meyrin"], kind: "site", country: "CH", parent: "canton-of-geneva", lat: 46.234, lon: 6.055 },
  { id: "hamburg", name: "Hamburg", kind: "city", country: "DE", isoCode: "DE-HH", lat: 53.5511, lon: 9.9937 },
  { id: "berlin", name: "Berlin", kind: "city", country: "DE", isoCode: "DE-BE", lat: 52.52, lon: 13.405 },
  { id: "los-angeles", name: "Los Angeles", aliases: ["Long Beach", "LA"], kind: "city", country: "US", parent: "california", lat: 33.74, lon: -118.27 },
  { id: "san-francisco", name: "San Francisco", kind: "city", country: "US", parent: "california", lat: 37.7749, lon: -122.4194 },
  { id: "kennedy-space-center", name: "Kennedy Space Center", aliases: ["Cape Canaveral", "KSC"], kind: "site", country: "US", parent: "florida", lat: 28.5729, lon: -80.649 },
  { id: "new-york", name: "New York", aliases: ["New York City", "NYC"], kind: "city", country: "US", parent: "new-york-state", lat: 40.7128, lon: -74.006 },
  { id: "washington-dc", name: "Washington, D.C.", aliases: ["Washington DC", "Washington", "White House", "District of Columbia"], kind: "city", country: "US", isoCode: "US-DC", lat: 38.8977, lon: -77.0365 },
  { id: "mosul", name: "Mosul", kind: "city", country: "IQ", parent: "nineveh", lat: 36.34, lon: 43.13 },
  { id: "rio-de-janeiro", name: "Rio de Janeiro", aliases: ["Rio", "Maracanã", "Maracana"], kind: "city", country: "BR", parent: "rio-de-janeiro-state", lat: -22.9122, lon: -43.2302 },
  { id: "fukushima", name: "Fukushima", aliases: ["Tōhoku", "Tohoku", "Fukushima Daiichi"], kind: "area", country: "JP", lat: 37.4211, lon: 141.0328 },
  { id: "kyoto", name: "Kyoto", kind: "city", country: "JP", parent: "kyoto-prefecture", lat: 35.0116, lon: 135.7681 },
  { id: "port-au-prince", name: "Port-au-Prince", kind: "city", country: "HT", lat: 18.5944, lon: -72.3074 },
  { id: "beijing", name: "Beijing", kind: "city", country: "CN", isoCode: "CN-BJ", lat: 39.9042, lon: 116.4074 },
  { id: "sumatra", name: "Sumatra", aliases: ["Aceh"], kind: "area", country: "ID", lat: 3.316, lon: 95.854 },
  { id: "cape-town", name: "Cape Town", kind: "city", country: "ZA", parent: "western-cape", lat: -33.9249, lon: 18.4241 },
  { id: "montreal", name: "Montreal", aliases: ["Montréal"], kind: "city", country: "CA", parent: "quebec", lat: 45.5017, lon: -73.5673 },
  { id: "chernobyl", name: "Chernobyl", aliases: ["Chornobyl", "Pripyat"], kind: "site", country: "UA", lat: 51.389, lon: 30.099 },
  { id: "everest", name: "Mount Everest", aliases: ["Everest"], kind: "landmark", country: "NP", lat: 27.9881, lon: 86.925 },
  { id: "panama-city", name: "Panama City", kind: "city", country: "PA", lat: 8.9824, lon: -79.5199 },
  { id: "sidi-bouzid", name: "Sidi Bouzid", kind: "city", country: "TN", lat: 35.0382, lon: 9.4849 },
  { id: "baikonur", name: "Baikonur", aliases: ["Baikonur Cosmodrome"], kind: "site", country: "SU", lat: 45.92, lon: 63.342 },
];

/** States first, so a parent always comes before its children. */
export const PLACES: Place[] = [...STATES, ...STORY_SITES];

/** Where each story happened (story id → place ids, most specific first). */
export const STORY_PLACES: Record<string, string[]> = {
  "nato-hague-2025": ["the-hague"],
  "cannes-2025-panahi": ["cannes"],
  "kumbh-2025": ["prayagraj"],
  "paris-2024-opening": ["paris"],
  "cwc-2023-final": ["ahmedabad"],
  "who-covid-emergency-ends": ["geneva"],
  "covid-pandemic": ["geneva"],
  "chatgpt-release": ["san-francisco"],
  "chips-act": ["washington-dc"],
  "webb-launch": ["kourou"],
  "ports-backlog-2021": ["los-angeles"],
  "crew-dragon-demo2": ["kennedy-space-center"],
  "hurricane-florence": ["north-carolina"],
  "g20-hamburg-2017": ["hamburg"],
  "mosul-offensive": ["mosul"],
  "panama-papers": ["panama-city"],
  "falcon9-landing": ["kennedy-space-center"],
  "paris-agreement-adopted": ["paris"],
  "sdgs-adopted": ["new-york"],
  "world-cup-2014-final": ["rio-de-janeiro"],
  "higgs-announcement": ["cern"],
  "sts-135-landing": ["kennedy-space-center"],
  "tohoku-2011": ["fukushima"],
  "arab-spring-tunisia": ["sidi-bouzid"],
  "haiti-earthquake-2010": ["port-au-prince"],
  "lhc-first-beam": ["cern"],
  "lehman-bankruptcy": ["new-york"],
  "beijing-2008-opening": ["beijing"],
  "tsunami-2004": ["sumatra"],
  "columbia-disaster": ["texas"],
  "kyoto-protocol": ["kyoto"],
  "hubble-launch": ["kennedy-space-center"],
  "mandela-released": ["cape-town"],
  "berlin-wall-falls": ["berlin"],
  "www-proposal": ["cern"],
  "gorbachev-un-1988": ["new-york"],
  "montreal-protocol": ["montreal"],
  "chernobyl": ["chernobyl"],
  "challenger-disaster": ["kennedy-space-center"],
  "sts-1": ["kennedy-space-center"],
  "sputnik-1": ["baikonur"],
  "everest-1953": ["everest"],
  "udhr": ["paris"],
  "india-independence": ["new-delhi"],
};

/** A place with coordinates. */
export type Pinned = Place & { lat: number; lon: number };

const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id: string) => BY_ID.get(id);

/** The place a story is pinned to on the globe: its first place with coordinates inside one of its countries. */
export function placeOfStory(story: { id: string; countries: string[]; places?: string[] }, lookup: (id: string) => Place | undefined = placeById): Pinned | undefined {
  const ids = story.places ?? STORY_PLACES[story.id] ?? [];
  for (const id of ids) {
    const p = lookup(id);
    if (p && p.lat !== undefined && p.lon !== undefined && story.countries.includes(p.country)) return p as Pinned;
  }
  return undefined;
}

export const foldName = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[.,]/g, "").trim();

/** The place with coordinates that a search names exactly (by name or alias), if any — for the globe. */
export function placeNamed(q: string, places: Place[] = PLACES): Pinned | undefined {
  const t = foldName(q);
  if (!t) return undefined;
  return places.find((p) => p.lat !== undefined && p.lon !== undefined && (foldName(p.name) === t || p.aliases?.some((a) => foldName(a) === t))) as
    | Pinned
    | undefined;
}
