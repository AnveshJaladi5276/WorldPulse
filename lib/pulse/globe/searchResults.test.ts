import { describe, expect, it } from "vitest";
import { globeHits, resolveSearch, type ArchiveReader } from "./searchResults";
import type { ArchiveQuery } from "../archiveQuery";
import { placeOfStory } from "../data/places";
import { DEMO_EVENTS, DEMO_STORIES } from "../data/demoStories";
import { meaningsOf } from "../ambiguous";
import { COUNTRIES } from "../data/geography";
import { createNewsService } from "../newsService";
import type { Story, StoryQuery } from "../types";

/** An archive that answers from a list, as the API would. */
const reader = (stories: Story[], find: (q: ArchiveQuery) => Story[]): ArchiveReader => ({
  find: async (q) => {
    const items = find(q);
    return { items, total: items.length, match: items.length ? "exact" : "none" };
  },
  story: async (id) => stories.find((s) => s.id === id),
});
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
  const service = reader(stories, (q) => (q.country ? stories.filter((s) => s.countries.includes(q.country!)) : q.text ? stories : []));
  const countries = [
    { code: "IN", name: "India" },
    { code: "ID", name: "Indonesia" },
  ];
  const resolve = (r: Parameters<typeof resolveSearch>[1]) => resolveSearch(service, r, countries, (c) => c);

  it("a search that names a country lands on that country", async () => {
    const r = (await resolve({ q: "india" }));
    expect(r.top?.code).toBe("IN");
    // a story mainly about India comes before one India is only part of
    expect(r.top?.story.id).toBe("moon");
    expect(r.label).toBe("India");
    expect(r.total).toBe(2);
    expect(r.explore).toEqual({ country: "IN" });
  });

  it("a picked country suggestion does the same", async () => {
    expect((await resolve({ country: "ID" })).top).toMatchObject({ code: "ID", story: expect.objectContaining({ id: "tsunami" }) });
  });

  it("a picked story lands on that story", async () => {
    const r = (await resolve({ storyId: "moon", q: "moo" }));
    expect(r.top?.story.id).toBe("moon");
    expect(r.total).toBe(1);
  });

  it("other text is ranked as given, best match first", async () => {
    const r = (await resolve({ q: "ocean" }));
    expect(r.results[0].id).toBe("tsunami");
    expect(r.explore).toEqual({ q: "ocean" });
  });
});

describe("places on the globe", () => {
  const S = (id: string, countries: string[]) => ({ id, countries }) as unknown as Story;
  // real story ids, so their places (STORY_PLACE) apply
  const stories = [S("tsunami-2004", ["ID", "LK", "IN", "TH"]), S("cannes-2025-panahi", ["FR"]), S("udhr", ["FR"]), S("paris-agreement-in-force", ["FR"]), S("kumbh-2025", ["IN"]), S("cwc-2023-final", ["IN", "AU"])];
  const service = reader(stories, (q) =>
    q.country
      ? stories.filter((s) => s.countries.includes(q.country!))
      : q.region
        ? stories.filter((s) => s.countries.includes("FR"))
        : q.place
          ? stories.filter((s) => placeOfStory(s)?.id === q.place)
          : q.text?.toLowerCase() === "paris"
            ? [stories[3], stories[2]]
            : [],
  );
  const countries = [
    { code: "IN", name: "India" },
    { code: "FR", name: "France" },
  ];
  const resolve = (r: Parameters<typeof resolveSearch>[1]) => resolveSearch(service, r, countries, (c) => c, [{ id: "europe", name: "Europe" }]);

  it("a story is pinned where it happened, not in the middle of its country", async () => {
    const r = globeHits([stories[1]]);
    expect(r.top).toMatchObject({ key: "cannes", code: "FR", place: "Cannes" });
    expect(r.top!.lat).toBeCloseTo(43.55, 1);
  });

  it("a story with no known place is pinned to its country", async () => {
    const top = globeHits([stories[3]]).top;
    expect(top?.key).toBe("FR");
    expect(top?.place).toBeUndefined();
  });

  it("searching a place lands there, stories that happened there first", async () => {
    const r = (await resolve({ q: "Paris" }));
    expect(r.label).toBe("Paris");
    expect(r.top).toMatchObject({ key: "paris", story: expect.objectContaining({ id: "udhr" }) });
    expect(r.total).toBe(2);
  });

  it("an alias works too", async () => {
    expect((await resolve({ q: "Allahabad" })).top).toMatchObject({ key: "prayagraj" });
  });

  it("a country search pins its stories at their places inside it", async () => {
    const r = (await resolve({ q: "India" }));
    const keys = [r.top!.key, ...r.others.map((o) => o.key)];
    expect(keys).toContain("prayagraj");
    expect(keys).toContain("ahmedabad");
    // the tsunami happened off Sumatra; inside India it is pinned to India itself
    expect(keys).toContain("IN");
    expect(keys).not.toContain("sumatra");
  });

  it("a region search shows that region's stories", async () => {
    const r = (await resolve({ q: "europe" }));
    expect(r.label).toBe("Europe");
    expect(r.explore).toEqual({ region: "europe" });
    expect(r.top?.code).toBe("FR");
  });
});

describe("place or news", () => {
  const real = createNewsService({ stories: DEMO_STORIES, events: DEMO_EVENTS });
  const archive = reader(DEMO_STORIES, (q) => real.query(q as StoryQuery));
  const resolve = (r: Parameters<typeof resolveSearch>[1]) => resolveSearch(archive, r, COUNTRIES, (c) => c, real.geo.continents);

  it("stops on a place when the search is about one", async () => {
    for (const q of ["India", "UK", "Cannes", "Europe", "India independence"]) {
      const r = (await resolve({ q }));
      expect(r.mode, q).toBe("place");
      expect(r.top, q).not.toBeNull();
    }
    expect((await resolve({ storyId: "cannes-2025-panahi" })).mode).toBe("place");
  });

  it("shows the news without the globe for topics, headlines and dates", async () => {
    for (const q of ["Climate", "Artificial intelligence", "Higgs boson", "26 December 2004", "1969", "Paris Agreement", "AI"]) {
      const r = (await resolve({ q }));
      expect(r.mode, q).toBe("news");
      expect(r.results.length, q).toBeGreaterThan(0);
    }
    expect((await resolve({ category: "space-astronomy" })).mode).toBe("news");
    expect((await resolve({ q: "Space", category: "space-astronomy" })).explore).toEqual({ category: "space-astronomy" });
  });

  it("gives each of several countries its own pin", async () => {
    const r = await resolve({ q: "india pakistan" });
    expect(r.mode).toBe("place");
    expect([r.top!.code, r.others[0].code]).toEqual(["IN", "PK"]);
  });

  it("knows everyday names, and doesn't read small words as countries", async () => {
    const asked: ArchiveQuery[] = [];
    const spy: ArchiveReader = { find: async (q) => (asked.push(q), { items: [], total: 0, match: "none" }), story: async () => undefined };
    for (const q of ["UK", "usa", "U.A.E.", "Burma", "Turkey"]) await resolveSearch(spy, { q }, COUNTRIES, (c) => c);
    expect(asked.map((q) => q.country)).toEqual(["GB", "US", "AE", "MM", "TR"]);
    asked.length = 0;
    for (const q of ["it", "AI", "in"]) await resolveSearch(spy, { q }, COUNTRIES, (c) => c);
    expect(asked.map((q) => q.country)).toEqual([undefined, undefined, undefined]);
    // "us" is only a country in capitals inside a longer search.
    const us = reader([story("a", ["US"])], () => [story("a", ["US"])]);
    expect((await resolveSearch(us, { q: "tell us about floods" }, COUNTRIES, (c) => c)).mode).toBe("news");
    expect((await resolveSearch(us, { q: "US floods" }, COUNTRIES, (c) => c)).mode).toBe("place");
  });

  it("searches a picked meaning: the country, or the words inside another one", async () => {
    const asked: ArchiveQuery[] = [];
    const spy: ArchiveReader = { find: async (q) => (asked.push(q), { items: [], total: 0, match: "none" }), story: async () => undefined };
    for (const m of meaningsOf("georgia")) await resolveSearch(spy, m.search, COUNTRIES, (c) => c);
    expect(asked).toMatchObject([{ country: "GE" }, { text: "Georgia", country: "US" }]);
    // Every meaning points at something that exists.
    for (const name of ["georgia", "korea", "congo", "america", "washington", "virgin islands", "micronesia"]) {
      expect(meaningsOf(name.toUpperCase()).length, name).toBeGreaterThan(1);
      for (const { label, search } of meaningsOf(name)) {
        if (search.country) expect(real.geo.countryName(search.country), label).toBe(label);
        if (search.region) expect(real.geo.region(search.region)?.name, label).toBe(label);
      }
    }
    expect(meaningsOf("georgia elections")).toEqual([]);
  });

  it("finds nothing for nonsense", async () => {
    expect((await resolve({ q: "zzqqy" }))).toMatchObject({ mode: "news", total: 0, results: [] });
  });

  it("keeps the server's total and says when the matches are only close", async () => {
    const many: ArchiveReader = { find: async () => ({ items: DEMO_STORIES.slice(0, 3), total: 7000, match: "closest" }), story: async () => undefined };
    expect(await resolveSearch(many, { q: "some words" }, COUNTRIES, (c) => c)).toMatchObject({ total: 7000, exact: false, mode: "news" });
  });

  it("passes on a failure instead of showing it as no results", async () => {
    const down: ArchiveReader = { find: () => Promise.reject(new Error("down")), story: () => Promise.reject(new Error("down")) };
    await expect(resolveSearch(down, { q: "India" }, COUNTRIES, (c) => c)).rejects.toThrow("down");
  });
});
