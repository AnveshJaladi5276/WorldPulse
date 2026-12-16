import type { Country, Region, RegionId } from "../types";

export const REGIONS: Region[] = [
  { id: "asia", name: "Asia", blurb: "From the Middle East to the Pacific rim" },
  { id: "europe", name: "Europe", blurb: "The European Union, the UK and beyond" },
  { id: "africa", name: "Africa", blurb: "Fifty-four countries, one continent" },
  { id: "north-america", name: "North America", blurb: "Canada, the US, Mexico, Central America and the Caribbean" },
  { id: "south-america", name: "South America", blurb: "From the Andes to the Amazon" },
  { id: "oceania", name: "Oceania", blurb: "Australia, New Zealand and the Pacific islands" },
];

export const COUNTRIES: Country[] = [
  { code: "IN", name: "India", region: "asia" },
  { code: "CN", name: "China", region: "asia" },
  { code: "JP", name: "Japan", region: "asia" },
  { code: "TH", name: "Thailand", region: "asia" },
  { code: "PK", name: "Pakistan", region: "asia" },
  { code: "IQ", name: "Iraq", region: "asia" },
  { code: "TN", name: "Tunisia", region: "africa" },
  { code: "ZA", name: "South Africa", region: "africa" },
  { code: "CD", name: "DR Congo", region: "africa" },
  { code: "NG", name: "Nigeria", region: "africa" },
  { code: "EG", name: "Egypt", region: "africa" },
  { code: "LR", name: "Liberia", region: "africa" },
  { code: "SL", name: "Sierra Leone", region: "africa" },
  { code: "GN", name: "Guinea", region: "africa" },
  { code: "DE", name: "Germany", region: "europe" },
  { code: "FR", name: "France", region: "europe" },
  { code: "NL", name: "Netherlands", region: "europe" },
  { code: "CH", name: "Switzerland", region: "europe" },
  { code: "GB", name: "United Kingdom", region: "europe" },
  { code: "UA", name: "Ukraine", region: "europe" },
  { code: "RU", name: "Russia", region: "europe" },
  { code: "EU", name: "European Union", region: "europe" },
  { code: "US", name: "United States", region: "north-america" },
  { code: "HT", name: "Haiti", region: "north-america" },
  { code: "CA", name: "Canada", region: "north-america" },
  { code: "BR", name: "Brazil", region: "south-america" },
  { code: "AR", name: "Argentina", region: "south-america" },
  { code: "CL", name: "Chile", region: "south-america" },
  { code: "AU", name: "Australia", region: "oceania" },
  { code: "NZ", name: "New Zealand", region: "oceania" },
  { code: "ID", name: "Indonesia", region: "asia" },
  { code: "LK", name: "Sri Lanka", region: "asia" },
  { code: "NP", name: "Nepal", region: "asia" },
  { code: "MX", name: "Mexico", region: "north-america" },
  { code: "PA", name: "Panama", region: "north-america" },
  { code: "SU", name: "Soviet Union (historical)", region: "europe" },
];

export const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
export const REGION_BY_ID = new Map(REGIONS.map((r) => [r.id, r]));

export function countryName(code: string) {
  return COUNTRY_BY_CODE.get(code)?.name ?? code;
}

export function countriesIn(region: RegionId) {
  return COUNTRIES.filter((c) => c.region === region);
}
