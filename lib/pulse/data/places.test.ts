import { describe, expect, it } from "vitest";
import { DEMO_STORIES } from "./demoStories";
import { COUNTRIES } from "./geography";
import { placeById, placeNamed, placeOfStory, PLACES, STORY_PLACES } from "./places";

describe("places", () => {
  it("every story's places exist and lie in one of the story's countries", () => {
    const stories = new Map(DEMO_STORIES.map((s) => [s.id, s]));
    for (const [storyId, placeIds] of Object.entries(STORY_PLACES)) {
      const s = stories.get(storyId);
      expect(s, storyId).toBeDefined();
      expect(s!.places).toEqual(placeIds);
      for (const id of placeIds) {
        const p = placeById(id);
        expect(p, id).toBeDefined();
        expect(s!.countries, `${storyId} → ${id}`).toContain(p!.country);
      }
      expect(placeOfStory(s!)).toBe(placeById(placeIds[0]));
    }
  });

  it("every place has a known country, a known parent in the same country, and sane coordinates when it has any", () => {
    const codes = new Set(COUNTRIES.map((c) => c.code));
    const seen = new Set<string>();
    for (const p of PLACES) {
      expect(codes.has(p.country), p.id).toBe(true);
      if (p.parent) {
        // Parents come first, so the seed can insert in order.
        expect(seen.has(p.parent), `${p.id} → ${p.parent}`).toBe(true);
        expect(placeById(p.parent)!.country).toBe(p.country);
      }
      seen.add(p.id);
      expect(p.lat === undefined).toBe(p.lon === undefined);
      if (p.lat !== undefined) {
        expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
        expect(Math.abs(p.lon!)).toBeLessThanOrEqual(180);
      }
      if (p.isoCode) expect(p.isoCode.startsWith(`${p.country}-`), p.id).toBe(true);
    }
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
  });

  it("every place where a story happened has coordinates and is used", () => {
    const used = new Set(Object.values(STORY_PLACES).flat());
    for (const id of used) expect(placeById(id)!.lat, id).toBeDefined();
    for (const p of PLACES) if (p.kind !== "state") expect(used.has(p.id), p.id).toBe(true);
  });

  it("finds a place with coordinates by name or alias, ignoring case, accents and punctuation", () => {
    expect(placeNamed("cannes")?.id).toBe("cannes");
    expect(placeNamed("  Maracana ")?.id).toBe("rio-de-janeiro");
    expect(placeNamed("washington dc")?.id).toBe("washington-dc");
    expect(placeNamed("tohoku")?.id).toBe("fukushima");
    expect(placeNamed("texas")?.id).toBe("texas");
    // A state without coordinates is not a globe pin.
    expect(placeNamed("california")).toBeUndefined();
    expect(placeNamed("france")).toBeUndefined();
  });
});
