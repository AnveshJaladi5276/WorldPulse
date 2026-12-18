import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_EVENTS, DEMO_STORIES } from "./data/demoStories";
import { COUNTRIES, REGIONS, REGIONS_ALL, SUBREGIONS } from "./data/geography";
import { ORGANISATIONS, STORY_ORGANISATIONS } from "./data/organisations";
import { WORLD_COUNTRIES } from "./data/worldCountries";
import { createGeography, DEFAULT_GEOGRAPHY as geo } from "./geo";
import { createNewsService } from "./newsService";

const svc = createNewsService({ mode: "demo", stories: DEMO_STORIES, events: DEMO_EVENTS });
const ids = (q: Parameters<typeof svc.query>[0]) => svc.query(q).map((s) => s.id);
const tsv = (f: string) =>
  readFileSync(new URL(`./data/reference/${f}`, import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .slice(1)
    .map((l) => l.split("\t"));

describe("world geography data", () => {
  it("has every ISO 3166-1 entry exactly once, with the codes of the reference tables", () => {
    const iso = tsv("iso-3166-1.tsv");
    expect(WORLD_COUNTRIES).toHaveLength(249);
    expect(new Set(WORLD_COUNTRIES.map((c) => c.code)).size).toBe(249);
    expect(new Set(WORLD_COUNTRIES.map((c) => c.alpha3)).size).toBe(249);
    const byCode = new Map(WORLD_COUNTRIES.map((c) => [c.code, c]));
    for (const [a2, a3, independent] of iso) {
      expect(byCode.get(a2)?.alpha3, a2).toBe(a3);
      expect(byCode.get(a2)?.independent, a2).toBe(independent === "Yes");
    }
    for (const [, , , , m49, a2] of tsv("un-m49.tsv")) expect(byCode.get(a2)?.m49, a2).toBe(m49);
  });

  it("places every country in a continent, and its subregion inside that continent", () => {
    const continents = new Set(REGIONS.map((r) => r.id));
    const subs = new Map(SUBREGIONS.map((r) => [r.id, r]));
    for (const c of COUNTRIES) {
      expect(continents.has(c.region), c.code).toBe(true);
      if (c.subregion) expect(subs.get(c.subregion)?.parent, c.code).toBe(c.region);
    }
    expect(new Set(REGIONS_ALL.map((r) => r.id)).size).toBe(REGIONS_ALL.length);
    expect(geo.country("IN")).toMatchObject({ region: "asia", subregion: "southern-asia", alpha3: "IND" });
    expect(geo.country("AQ")?.region).toBe("antarctica");
  });

  it("keeps the names the app already used", () => {
    expect(geo.countryName("CD")).toBe("DR Congo");
    expect(geo.countryName("US")).toBe("United States");
    expect(geo.countryName("SU")).toBe("Soviet Union (historical)");
  });

  it("links stories only to organisations they name", () => {
    const byId = new Map(DEMO_STORIES.map((s) => [s.id, s]));
    for (const [id, orgs] of Object.entries(STORY_ORGANISATIONS)) {
      const s = byId.get(id)!;
      const text = [s.headline, s.summary, ...s.topics].join(" ").toLowerCase();
      for (const o of orgs) {
        const org = ORGANISATIONS.find((x) => x.id === o)!;
        const names = [org.name, org.acronym, ...(org.aliases ?? [])].filter(Boolean).map((n) => n!.toLowerCase());
        expect(names.some((n) => text.includes(n)), `${id} → ${o}`).toBe(true);
      }
    }
    expect(new Set(ORGANISATIONS.map((o) => o.id)).size).toBe(ORGANISATIONS.length);
  });
});

describe("geography lookups", () => {
  it("resolves a country from a code, an alpha-3 code, a name or an alias", () => {
    for (const t of ["KR", "kor", "South Korea", "Korea, Republic of", "Republic of Korea"]) expect(geo.resolveCountry(t), t).toBe("KR");
    expect(geo.resolveCountry("Côte d'Ivoire")).toBe("CI");
    expect(geo.resolveCountry("Narnia")).toBeUndefined();
  });

  it("knows the countries in a continent or a subregion", () => {
    expect(geo.countriesIn("western-africa").map((c) => c.code)).toContain("NG");
    expect(geo.countriesIn("africa").length).toBeGreaterThan(50);
    expect(geo.subregions("asia").map((r) => r.id)).toEqual(expect.arrayContaining(["southern-asia", "eastern-asia"]));
  });

  it("puts a story's places inside their parents", () => {
    expect([...geo.placesOf({ places: ["los-angeles"] })]).toEqual(["los-angeles", "california"]);
    expect(geo.placeLabel("cannes")).toBe("Cannes, Provence-Alpes-Côte d'Azur");
    // An unknown (e.g. newly ingested) place is still kept.
    expect([...geo.placesOf({ places: ["xx-new"] })]).toEqual(["xx-new"]);
  });

  it("resolves organisations by id, acronym, name or alias", () => {
    expect(geo.resolveOrganisation("who")).toBe("who");
    expect(geo.resolveOrganisation("World Health Organization")).toBe("who");
    expect(geo.resolveOrganisation("Arab League")).toBe("arab-league");
  });

  it("can be built from API data with ingested places", () => {
    const g = createGeography({
      regions: REGIONS_ALL,
      countries: COUNTRIES,
      places: [...geo.places, { id: "fr-lyon", name: "Lyon", kind: "city", country: "FR" }],
      organisations: ORGANISATIONS,
    });
    expect(g.placesIn("FR").map((p) => p.id)).toContain("fr-lyon");
  });
});

describe("geography filters", () => {
  it("filters by subregion, place (with its parents) and organisation, and combines them", () => {
    expect(new Set(ids({ region: "western-africa" }))).toEqual(new Set(["africa-wild-polio-free", "ebola-pheic"]));
    expect(new Set(ids({ place: "california" }))).toEqual(new Set(["chatgpt-release", "ports-backlog-2021"]));
    expect(ids({ place: "cannes" })).toEqual(["cannes-2025-panahi"]);
    expect(new Set(ids({ organisation: "who" }))).toEqual(new Set(["who-covid-emergency-ends", "africa-wild-polio-free", "covid-pandemic", "ebola-pheic"]));
    expect(ids({ organisation: "CERN", from: "2010-01-01" })).toEqual(["higgs-announcement"]);
    expect(ids({ country: "KE" })).toEqual([]); // supported, no stories yet
    expect(ids({ region: "antarctica" })).toEqual([]);
  });

  it("finds stories by place, parent place and organisation names", () => {
    expect(ids({ text: "California" })).toEqual(expect.arrayContaining(["chatgpt-release", "ports-backlog-2021"]));
    expect(ids({ text: "Zuid-Holland" })).toContain("nato-hague-2025");
    expect(ids({ text: "World Health Organization" })).toContain("ebola-pheic");
  });

  it("counts stories per country, region, place and organisation", () => {
    const c = svc.geoCounts();
    expect(c.country.get("IN")).toBeGreaterThan(5);
    expect(c.region.get("antarctica")).toBeUndefined();
    expect(c.place.get("florida")).toBe(c.place.get("kennedy-space-center"));
    expect(c.organisation.get("who")).toBe(4);
    expect(svc.snapshot().continents).toBe(6);
  });
});
