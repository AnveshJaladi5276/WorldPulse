import { describe, expect, it } from "vitest";
import { DEMO_STORIES } from "./demoStories";
import { COUNTRIES } from "./geography";
import { placeById, placeNamed, placeOfStory, PLACES, STORY_PLACE } from "./places";

describe("places", () => {
  it("every story's place exists and lies in one of the story's countries", () => {
    const stories = new Map(DEMO_STORIES.map((s) => [s.id, s]));
    for (const [storyId, placeId] of Object.entries(STORY_PLACE)) {
      const s = stories.get(storyId);
      const p = placeById(placeId);
      expect(s, storyId).toBeDefined();
      expect(p, placeId).toBeDefined();
      expect(s!.countries, `${storyId} → ${placeId}`).toContain(p!.country);
      expect(placeOfStory(s!)).toBe(p);
    }
  });

  it("every place is used, has a known country and sane coordinates", () => {
    const used = new Set(Object.values(STORY_PLACE));
    const codes = new Set(COUNTRIES.map((c) => c.code));
    for (const p of PLACES) {
      expect(used.has(p.id), p.id).toBe(true);
      expect(codes.has(p.country), p.id).toBe(true);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
    }
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
  });

  it("finds a place by name or alias, ignoring case, accents and punctuation", () => {
    expect(placeNamed("cannes")?.id).toBe("cannes");
    expect(placeNamed("  Maracana ")?.id).toBe("rio-de-janeiro");
    expect(placeNamed("washington dc")?.id).toBe("washington-dc");
    expect(placeNamed("tohoku")?.id).toBe("fukushima");
    expect(placeNamed("france")).toBeUndefined();
  });
});
