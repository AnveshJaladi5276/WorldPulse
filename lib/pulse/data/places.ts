/**
 * Places the demonstration stories happened at, so the globe can pin a story (and a search for the
 * place) to the right spot rather than the middle of its country. Coordinates are in degrees.
 * Only places that are documented for the story are listed; a story without one is pinned to its
 * country. Each place belongs to one of its stories' countries (checked in places.test.ts).
 */
export interface Place {
  id: string;
  name: string;
  /** Other names a search may use. */
  aliases?: string[];
  /** Country code (as in geography.ts). */
  country: string;
  lat: number;
  lon: number;
}

export const PLACES: Place[] = [
  { id: "the-hague", name: "The Hague", aliases: ["Den Haag"], country: "NL", lat: 52.0705, lon: 4.3007 },
  { id: "cannes", name: "Cannes", country: "FR", lat: 43.5528, lon: 7.0174 },
  { id: "paris", name: "Paris", aliases: ["Le Bourget"], country: "FR", lat: 48.8566, lon: 2.3522 },
  { id: "kourou", name: "Kourou", aliases: ["French Guiana", "Guiana Space Centre"], country: "FR", lat: 5.236, lon: -52.769 },
  { id: "prayagraj", name: "Prayagraj", aliases: ["Allahabad"], country: "IN", lat: 25.4358, lon: 81.8463 },
  { id: "ahmedabad", name: "Ahmedabad", country: "IN", lat: 23.0225, lon: 72.5714 },
  { id: "new-delhi", name: "New Delhi", aliases: ["Delhi"], country: "IN", lat: 28.6139, lon: 77.209 },
  { id: "geneva", name: "Geneva", country: "CH", lat: 46.2044, lon: 6.1432 },
  { id: "cern", name: "CERN", aliases: ["Large Hadron Collider", "LHC", "Meyrin"], country: "CH", lat: 46.234, lon: 6.055 },
  { id: "hamburg", name: "Hamburg", country: "DE", lat: 53.5511, lon: 9.9937 },
  { id: "berlin", name: "Berlin", country: "DE", lat: 52.52, lon: 13.405 },
  { id: "los-angeles", name: "Los Angeles", aliases: ["Long Beach", "LA"], country: "US", lat: 33.74, lon: -118.27 },
  { id: "san-francisco", name: "San Francisco", country: "US", lat: 37.7749, lon: -122.4194 },
  { id: "north-carolina", name: "North Carolina", aliases: ["Carolinas", "Wrightsville Beach"], country: "US", lat: 34.21, lon: -77.8 },
  { id: "kennedy-space-center", name: "Kennedy Space Center", aliases: ["Cape Canaveral", "KSC", "Florida"], country: "US", lat: 28.5729, lon: -80.649 },
  { id: "texas", name: "Texas", country: "US", lat: 31.6, lon: -94.7 },
  { id: "new-york", name: "New York", aliases: ["New York City", "NYC"], country: "US", lat: 40.7128, lon: -74.006 },
  { id: "washington-dc", name: "Washington, D.C.", aliases: ["Washington DC", "Washington", "White House"], country: "US", lat: 38.8977, lon: -77.0365 },
  { id: "mosul", name: "Mosul", country: "IQ", lat: 36.34, lon: 43.13 },
  { id: "rio-de-janeiro", name: "Rio de Janeiro", aliases: ["Rio", "Maracanã", "Maracana"], country: "BR", lat: -22.9122, lon: -43.2302 },
  { id: "fukushima", name: "Fukushima", aliases: ["Tōhoku", "Tohoku", "Fukushima Daiichi"], country: "JP", lat: 37.4211, lon: 141.0328 },
  { id: "kyoto", name: "Kyoto", country: "JP", lat: 35.0116, lon: 135.7681 },
  { id: "port-au-prince", name: "Port-au-Prince", country: "HT", lat: 18.5944, lon: -72.3074 },
  { id: "beijing", name: "Beijing", country: "CN", lat: 39.9042, lon: 116.4074 },
  { id: "sumatra", name: "Sumatra", aliases: ["Aceh"], country: "ID", lat: 3.316, lon: 95.854 },
  { id: "cape-town", name: "Cape Town", country: "ZA", lat: -33.9249, lon: 18.4241 },
  { id: "montreal", name: "Montreal", aliases: ["Montréal"], country: "CA", lat: 45.5017, lon: -73.5673 },
  { id: "chernobyl", name: "Chernobyl", aliases: ["Chornobyl", "Pripyat"], country: "UA", lat: 51.389, lon: 30.099 },
  { id: "everest", name: "Mount Everest", aliases: ["Everest"], country: "NP", lat: 27.9881, lon: 86.925 },
  { id: "panama-city", name: "Panama City", country: "PA", lat: 8.9824, lon: -79.5199 },
  { id: "sidi-bouzid", name: "Sidi Bouzid", country: "TN", lat: 35.0382, lon: 9.4849 },
  { id: "baikonur", name: "Baikonur", aliases: ["Baikonur Cosmodrome"], country: "SU", lat: 45.92, lon: 63.342 },
];

/** Where each story happened (story id → place id). */
export const STORY_PLACE: Record<string, string> = {
  "nato-hague-2025": "the-hague",
  "cannes-2025-panahi": "cannes",
  "kumbh-2025": "prayagraj",
  "paris-2024-opening": "paris",
  "cwc-2023-final": "ahmedabad",
  "who-covid-emergency-ends": "geneva",
  "covid-pandemic": "geneva",
  "chatgpt-release": "san-francisco",
  "chips-act": "washington-dc",
  "webb-launch": "kourou",
  "ports-backlog-2021": "los-angeles",
  "crew-dragon-demo2": "kennedy-space-center",
  "hurricane-florence": "north-carolina",
  "g20-hamburg-2017": "hamburg",
  "mosul-offensive": "mosul",
  "panama-papers": "panama-city",
  "falcon9-landing": "kennedy-space-center",
  "paris-agreement-adopted": "paris",
  "sdgs-adopted": "new-york",
  "world-cup-2014-final": "rio-de-janeiro",
  "higgs-announcement": "cern",
  "sts-135-landing": "kennedy-space-center",
  "tohoku-2011": "fukushima",
  "arab-spring-tunisia": "sidi-bouzid",
  "haiti-earthquake-2010": "port-au-prince",
  "lhc-first-beam": "cern",
  "lehman-bankruptcy": "new-york",
  "beijing-2008-opening": "beijing",
  "tsunami-2004": "sumatra",
  "columbia-disaster": "texas",
  "kyoto-protocol": "kyoto",
  "hubble-launch": "kennedy-space-center",
  "mandela-released": "cape-town",
  "berlin-wall-falls": "berlin",
  "www-proposal": "cern",
  "gorbachev-un-1988": "new-york",
  "montreal-protocol": "montreal",
  "chernobyl": "chernobyl",
  "challenger-disaster": "kennedy-space-center",
  "sts-1": "kennedy-space-center",
  "sputnik-1": "baikonur",
  "everest-1953": "everest",
  "udhr": "paris",
  "india-independence": "new-delhi",
};

const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id: string) => BY_ID.get(id);

/** The place a story happened at, if known. */
export function placeOfStory(story: { id: string; countries: string[] }): Place | undefined {
  const id = STORY_PLACE[story.id];
  const p = id ? BY_ID.get(id) : undefined;
  return p && story.countries.includes(p.country) ? p : undefined;
}

const fold = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[.,]/g, "").trim();

/** The place a search names exactly (by name or alias), if any. */
export function placeNamed(q: string): Place | undefined {
  const t = fold(q);
  if (!t) return undefined;
  return PLACES.find((p) => fold(p.name) === t || p.aliases?.some((a) => fold(a) === t));
}
