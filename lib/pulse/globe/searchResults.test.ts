import { describe, expect, it } from "vitest";
import { globeHits, resolveSearch } from "./searchResults";
import type { Story } from "../types";

const story = (id: string, countries: string[]) => ({ id, countries }) as unknown as Story;

describe("globeHits", () => {
  it("pins the best story that has a place, and one story per other country", () => {
    const r = globeHits([story("space", []), story("a", ["FR"]), story("b", ["FR", "DE"]), story("c", ["DE"]), story("d", ["US"])]);
    expect(r.top).toEqual({ code: "FR", story: expect.objectContaining({ id: "a" }) });
    expect(r.others.map((o) => [o.code, o.story.id])).toEqual([
      ["DE", "c"],
      ["US", "d"],
    ]);
    expect(r.placed).toBe(4);
  });

  it("returns nothing to pin when no result has a known country", () => {
    expect(globeHits([story("space", []), story("x", ["ZZ"])])).toEqual({ top: null, others: [], placed: 0 });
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
    expect(resolve({ country: "ID" }).top).toEqual({ code: "ID", story: expect.objectContaining({ id: "tsunami" }) });
  });

  it("a picked story lands on that story", () => {
    const r = resolve({ storyId: "moon", q: "moo" });
    expect(r.top?.story.id).toBe("moon");
    expect(r.total).toBe(1);
  });

  it("other text is ranked as given, best match first", () => {
    const r = resolve({ q: "ocean" });
    expect(r.top?.code).toBe("ID");
    expect(r.explore).toEqual({ q: "ocean" });
  });
});
