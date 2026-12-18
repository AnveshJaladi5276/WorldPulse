import { describe, expect, it } from "vitest";
import { globeHits, resolveSearch } from "./searchResults";
import { DEMO_EVENTS, DEMO_STORIES } from "../data/demoStories";
import { COUNTRIES } from "../data/geography";
import { createNewsService } from "../newsService";
import type { Story } from "../types";

const story = (id: string, countries: string[]) => ({ id, countries }) as unknown as Story;

describe("globeHits", () => {
  it("pins the best story that has a place, and one story per other country", () => {
    const r = globeHits([story("space", []), story("a", ["FR"]), story("b", ["FR", "DE"]), story("c", ["DE"]), story("d", ["US"])]);
    expect(r.top).toMatchObject({ key: "FR", code: "FR", story: expect.objectContaining({ id: "a" }) });
    expect(r.others.map((o) => [o.code, o.story.id])).toEqual([
      ["DE", "c"],
      ["US", "d"],
    ]);
    expect(r.placed).toBe(4);
  });

  it("returns nothing to pin when no result has a known country", () => {
    expect(globeHits([story("space", []), story("x", ["ZZ"])])).toEqual({ top: null, others: [], placed: 0, all: [] });
  });

  it("caps the other pins", () => {
    const codes = ["FR", "DE", "US", "IN", "CN", "JP", "BR", "AU", "CA"];
    expect(globeHits(codes.map((c, i) => story(String(i), [c])), 4).others).toHaveLength(4);
  });
});

describe("resolveSearch", () => {
  const stories = [story("tsunami", ["ID", "IN"]), story("moon", ["IN"]), story("space", [])];
  const service = {
    query: (q: { country?: string; text?: string; category?: string }) =>
      q.country ? stories.filter((s) => s.countries.includes(q.country!)) : q.text ? stories : [],
    search: () => ({ stories, exact: true }),
    story: (id: string) => stories.find((s) => s.id === id),
  };
  const countries = [
    { code: "IN", name: "India" },
    { code: "ID", name: "Indonesia" },
  ];
  const resolve = (r: Parameters<typeof resolveSearch>[1]) => resolveSearch(service as never, r, countries, (c) => c);

  it("a search that names a country lands on that country", () => {
    const r = resolve({ q: "india" });
    expect(r.top?.code).toBe("IN");
    // a story mainly about India comes before one India is only part of
    expect(r.top?.story.id).toBe("moon");
    expect(r.label).toBe("India");
    expect(r.total).toBe(2);
    expect(r.explore).toEqual({ country: "IN" });
  });

  it("a picked country suggestion does the same", () => {
    expect(resolve({ country: "ID" }).top).toMatchObject({ code: "ID", story: expect.objectContaining({ id: "tsunami" }) });
  });

  it("a picked story lands on that story", () => {
    const r = resolve({ storyId: "moon", q: "moo" });
    expect(r.top?.story.id).toBe("moon");
    expect(r.total).toBe(1);
  });

  it("other text is ranked as given, best match first", () => {
    const r = resolve({ q: "ocean" });
    expect(r.results[0].id).toBe("tsunami");
    expect(r.explore).toEqual({ q: "ocean" });
  });
});

describe("places on the globe", () => {
  const S = (id: string, countries: string[]) => ({ id, countries }) as unknown as Story;
  // real story ids, so their places (STORY_PLACE) apply
  const stories = [S("tsunami-2004", ["ID", "LK", "IN", "TH"]), S("cannes-2025-panahi", ["FR"]), S("udhr", ["FR"]), S("paris-agreement-in-force", ["FR"]), S("kumbh-2025", ["IN"]), S("cwc-2023-final", ["IN", "AU"])];
  const service = {
    query: (q: { country?: string; text?: string; region?: string }) =>
      q.country ? stories.filter((s) => s.countries.includes(q.country!)) : q.region ? stories.filter((s) => s.countries.includes("FR")) : q.text?.toLowerCase() === "paris" ? [stories[3], stories[2]] : stories,
    story: (id: string) => stories.find((s) => s.id === id),
  };
  const countries = [
    { code: "IN", name: "India" },
    { code: "FR", name: "France" },
  ];
  const resolve = (r: Parameters<typeof resolveSearch>[1]) => resolveSearch(service as never, r, countries, (c) => c, [{ id: "europe", name: "Europe" }]);

  it("a story is pinned where it happened, not in the middle of its country", () => {
    const r = globeHits([stories[1]]);
    expect(r.top).toMatchObject({ key: "cannes", code: "FR", place: "Cannes" });
    expect(r.top!.lat).toBeCloseTo(43.55, 1);
  });

  it("a story with no known place is pinned to its country", () => {
    const top = globeHits([stories[3]]).top;
    expect(top?.key).toBe("FR");
    expect(top?.place).toBeUndefined();
  });

  it("searching a place lands there, stories that happened there first", () => {
    const r = resolve({ q: "Paris" });
    expect(r.label).toBe("Paris");
    expect(r.top).toMatchObject({ key: "paris", story: expect.objectContaining({ id: "udhr" }) });
    expect(r.total).toBe(2);
  });

  it("an alias works too", () => {
    expect(resolve({ q: "Allahabad" }).top).toMatchObject({ key: "prayagraj" });
  });

  it("a country search pins its stories at their places inside it", () => {
    const r = resolve({ q: "India" });
    const keys = [r.top!.key, ...r.others.map((o) => o.key)];
    expect(keys).toContain("prayagraj");
    expect(keys).toContain("ahmedabad");
    // the tsunami happened off Sumatra; inside India it is pinned to India itself
    expect(keys).toContain("IN");
    expect(keys).not.toContain("sumatra");
  });

  it("a region search shows that region's stories", () => {
    const r = resolve({ q: "europe" });
    expect(r.label).toBe("Europe");
    expect(r.explore).toEqual({ region: "europe" });
    expect(r.top?.code).toBe("FR");
  });
});

describe("place or news", () => {
  const real = createNewsService({ mode: "demo", stories: DEMO_STORIES, events: DEMO_EVENTS });
  const resolve = (r: Parameters<typeof resolveSearch>[1]) => resolveSearch(real, r, COUNTRIES, (c) => c, real.geo.continents);

  it("stops on a place when the search is about one", () => {
    for (const q of ["India", "Cannes", "Europe", "Paris Agreement"]) {
      const r = resolve({ q });
      expect(r.mode, q).toBe("place");
      expect(r.top, q).not.toBeNull();
    }
    expect(resolve({ storyId: "cannes-2025-panahi" }).mode).toBe("place");
  });

  it("shows the news without the globe for topics, headlines and dates", () => {
    for (const q of ["Climate", "Artificial intelligence", "Higgs boson", "26 December 2004", "1969"]) {
      const r = resolve({ q });
      expect(r.mode, q).toBe("news");
      expect(r.results.length, q).toBeGreaterThan(0);
    }
    expect(resolve({ category: "space-astronomy" }).mode).toBe("news");
    expect(resolve({ q: "Space", category: "space-astronomy" }).explore).toEqual({ category: "space-astronomy" });
  });

  it("finds nothing for nonsense", () => {
    expect(resolve({ q: "zzqqy" })).toMatchObject({ mode: "news", total: 0, results: [] });
  });
});
