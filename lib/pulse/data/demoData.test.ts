import { describe, expect, it } from "vitest";
import images from "../../assets/newsImages.json";
import { DEFAULT_TAXONOMY as tax } from "../taxonomy";
import { COUNTRY_BY_CODE, REGIONS } from "./geography";
import { DEMO_EVENTS, DEMO_STORIES } from "./demoStories";

const imageIds = new Set(images.map((i) => i.id));
const storyIds = new Set(DEMO_STORIES.map((s) => s.id));

describe("demo data integrity", () => {
  it("has unique story ids", () => expect(storyIds.size).toBe(DEMO_STORIES.length));
  it.each(DEMO_STORIES.map((s) => [s.id, s] as const))("%s is well-formed", (_, s) => {
    expect(tax.top.some((c) => c.slug === s.category), s.category).toBe(true);
    for (const c of s.countries) expect(COUNTRY_BY_CODE.has(c), c).toBe(true);
    if (s.image) expect(imageIds.has(s.image.id), s.image.id).toBe(true);
    if (s.eventId) expect(DEMO_EVENTS.some((e) => e.id === s.eventId), s.eventId).toBe(true);
    expect(s.sources.length).toBeGreaterThan(0);
    for (const src of s.sources) expect(src.url).toMatch(/^https:\/\//);
    const len = { day: 10, month: 7, year: 4 }[s.date.precision];
    expect(s.date.value).toHaveLength(len);
    expect(s.significance).toBeGreaterThanOrEqual(1);
    expect(s.impact).toBeLessThanOrEqual(5);
  });
  it("event timelines point at real stories", () => {
    for (const e of DEMO_EVENTS) {
      for (const p of e.timeline) if (p.storyId) expect(storyIds.has(p.storyId), p.storyId).toBe(true);
      for (const r of e.related) expect(DEMO_EVENTS.some((x) => x.id === r), r).toBe(true);
    }
  });
  it("covers every region and most categories, and says which have no stories", () => {
    const regions = new Set(DEMO_STORIES.flatMap((s) => s.countries.map((c) => COUNTRY_BY_CODE.get(c)!.region)));
    // Every inhabited continent has a story; Antarctica has none yet (nothing is invented for it).
    expect(REGIONS.filter((r) => !regions.has(r.id)).map((r) => r.id)).toEqual(["antarctica"]);
    const used = new Set(DEMO_STORIES.flatMap((s) => [...tax.ofStory(s)]));
    const empty = tax.top.filter((c) => !used.has(c.slug)).map((c) => c.slug);
    // Honest state of the curated collection: no story is invented to fill these.
    expect(empty).toEqual(["real-estate-housing"]);
  });
});
