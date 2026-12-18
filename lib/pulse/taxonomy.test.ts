import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_ALIASES } from "./data/categories";
import { DEMO_EVENTS, DEMO_STORIES } from "./data/demoStories";
import { STORY_CATEGORIES } from "./data/storyCategories";
import { createNewsService } from "./newsService";
import { createTaxonomy, DEFAULT_TAXONOMY as tax } from "./taxonomy";

const svc = createNewsService({ mode: "demo", stories: DEMO_STORIES, events: DEMO_EVENTS });
const ids = (q: Parameters<typeof svc.query>[0]) => svc.query(q).map((s) => s.id);

describe("category taxonomy", () => {
  it("starts with the 20 top-level categories of the brief, each with subcategories", () => {
    expect(tax.top).toHaveLength(20);
    for (const c of tax.top) expect(tax.children(c.slug).length, c.slug).toBeGreaterThan(5);
  });

  it("has unique slugs, real parents and no cycles", () => {
    const slugs = CATEGORIES.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const c of CATEGORIES) {
      if (c.parent) expect(tax.get(c.parent), c.slug).toBeDefined();
      expect(tax.rootOf(c.slug), c.slug).toBeDefined();
    }
  });

  it("keeps the same name apart under two parents", () => {
    expect(tax.get("defence-security--cybersecurity")?.parent).toBe("defence-security");
    expect(tax.get("technology-ai--cybersecurity")?.parent).toBe("technology-ai");
  });

  it("resolves every old slug to a top-level category, and never shadows a real one", () => {
    for (const a of CATEGORY_ALIASES) {
      expect(tax.get(a.alias)?.slug, a.alias).toBe(a.to);
      expect(tax.top.some((c) => c.slug === a.to), a.to).toBe(true);
      expect(CATEGORIES.some((c) => c.slug === a.alias), a.alias).toBe(false);
    }
    expect(tax.resolve("environment")).toBe("climate-environment");
    expect(tax.resolve("no-such-thing")).toBeUndefined();
  });

  it("takes new categories from data without code changes", () => {
    const more = createTaxonomy([...CATEGORIES, { slug: "sports--chess", name: "Chess", short: "Chess", description: "", related: [], parent: "sports" }, { slug: "sports--chess--blitz", name: "Blitz", short: "Blitz", description: "", related: [], parent: "sports--chess" }], CATEGORY_ALIASES);
    expect(more.children("sports").map((c) => c.slug)).toContain("sports--chess");
    expect(more.rootOf("sports--chess--blitz")).toBe("sports");
    expect([...more.ofStory({ category: "sports", subcategories: ["sports--chess--blitz"] })]).toEqual(expect.arrayContaining(["sports", "sports--chess", "sports--chess--blitz"]));
  });
});

describe("story classification", () => {
  it("classifies every story, and only real stories", () => {
    expect(Object.keys(STORY_CATEGORIES).sort()).toEqual(DEMO_STORIES.map((s) => s.id).sort());
  });

  it.each(DEMO_STORIES.map((s) => [s.id, s] as const))("%s: primary, secondary and subcategories are consistent", (_, s) => {
    const isTop = (slug: string) => tax.top.some((c) => c.slug === slug);
    expect(isTop(s.category), s.category).toBe(true);
    const secondary = s.secondary ?? [];
    expect(new Set(secondary).size).toBe(secondary.length);
    for (const c of secondary) {
      expect(isTop(c), c).toBe(true);
      expect(c).not.toBe(s.category);
    }
    expect(s.subcategories?.length, "at least one subcategory").toBeGreaterThan(0);
    for (const sub of s.subcategories ?? []) {
      expect(tax.get(sub)?.parent, sub).toBeDefined();
      // A subcategory belongs to one of the story's own categories.
      expect([s.category, ...secondary], sub).toContain(tax.rootOf(sub));
    }
  });

  it("lets one story sit in several categories", () => {
    expect(ids({ category: "technology-ai" })).toContain("eu-ai-act");
    expect(ids({ category: "law-justice" })).toContain("eu-ai-act");
    expect(ids({ category: "politics-governance" })).toContain("eu-ai-act");
  });
});

describe("category filters", () => {
  it("old slugs in saved links and follows still work", () => {
    expect(ids({ category: "environment" })).toEqual(ids({ category: "climate-environment" }));
    expect(ids({ category: "space" }).length).toBeGreaterThan(10);
  });

  it("filters by subcategory, alone or with its category", () => {
    expect(ids({ subcategory: "sports--cricket" })).toEqual(["cwc-2023-final"]);
    expect(ids({ category: "sports", subcategory: "sports--olympics" }).sort()).toEqual(["beijing-2008-opening", "paris-2024-opening"]);
  });

  it("an unknown category matches nothing (not everything)", () => {
    expect(ids({ category: "no-such-thing" })).toEqual([]);
  });

  it("a supported category with no stories is honestly empty", () => {
    expect(ids({ category: "real-estate-housing" })).toEqual([]);
  });

  it("counts stories under every category they belong to", () => {
    const counts = svc.categoryCounts();
    expect(counts.get("law-justice")).toBe(ids({ category: "law-justice" }).length);
    expect(counts.get("sports--football")).toBe(1);
  });

  it("suggests subcategories with their parent", () => {
    const s = svc.suggest("cricket").find((x) => x.kind === "category");
    expect(s?.label).toBe("Cricket · Sports");
    expect(s?.target.params).toEqual({ category: "sports", subcategory: "sports--cricket" });
  });
});
