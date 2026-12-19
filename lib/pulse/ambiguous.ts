import type { GlobeSearchRequest } from "./globe/searchResults";
import { plainWords } from "./text";

/** One meaning of a name that has several. */
export interface Meaning {
  label: string;
  /** Adds what tells it apart from the others. */
  hint: string;
  search: GlobeSearchRequest;
}

const country = (label: string, code: string, hint = "Country"): Meaning => ({ label, hint, search: { q: label, country: code } });
const state = (q: string, label: string, hint: string, within: string): Meaning => ({ label, hint, search: { q, within } });
const region = (label: string, id: string, hint = "Continent"): Meaning => ({ label, hint, search: { q: label, region: id } });

/** Names the reader is asked about instead of guessing. Keys are as plainWords() gives them. */
const MEANINGS: Record<string, Meaning[]> = {
  georgia: [country("Georgia", "GE", "Country in the Caucasus"), state("Georgia", "Georgia, United States", "US state", "US")],
  korea: [country("South Korea", "KR"), country("North Korea", "KP")],
  congo: [country("DR Congo", "CD", "Capital: Kinshasa"), country("Republic of the Congo", "CG", "Capital: Brazzaville")],
  america: [country("United States", "US"), region("North America", "north-america"), region("South America", "south-america")],
  washington: [
    { label: "Washington, D.C.", hint: "US capital", search: { q: "Washington, D.C." } },
    state("Washington state", "Washington State", "US state", "US"),
  ],
  "virgin islands": [country("US Virgin Islands", "VI", "US territory"), country("British Virgin Islands", "VG", "UK territory")],
  micronesia: [country("Micronesia", "FM"), region("Micronesia", "micronesia", "Pacific region")],
};

/** The meanings of a search that is exactly one ambiguous name. */
export const meaningsOf = (q: string): Meaning[] => MEANINGS[plainWords(q)] ?? [];
