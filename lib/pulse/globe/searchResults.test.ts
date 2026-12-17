import { describe, expect, it } from "vitest";
import { globeHits } from "./searchResults";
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
