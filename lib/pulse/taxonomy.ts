import { CATEGORIES, CATEGORY_ALIASES } from "./data/categories";
import type { Category, CategoryAlias, Story } from "./types";

/**
 * The category tree, built from whatever categories the data provides (the API's taxonomy in live
 * mode, the curated seed otherwise). Nothing else in the app lists categories by hand.
 */
export interface Taxonomy {
  /** Every category, top level first. */
  all: Category[];
  /** Top-level categories, in order. */
  top: Category[];
  get(slug: string): Category | undefined;
  /** Canonical slug for a slug or alias ("environment" → "climate-environment"); undefined if unknown. */
  resolve(slug: string): string | undefined;
  /** Direct subcategories. */
  children(slug: string): Category[];
  /** The top-level category a slug belongs to (itself if it is top level). */
  rootOf(slug: string): string | undefined;
  /** "Climate, Environment & Nature" (or the short name); falls back to the slug. */
  name(slug: string, short?: boolean): string;
  /** Every category slug a story belongs to, including the parents of its subcategories. */
  ofStory(story: Pick<Story, "category" | "secondary" | "subcategories">): Set<string>;
}

export function createTaxonomy(categories: Category[], aliases: CategoryAlias[] = []): Taxonomy {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const alias = new Map(aliases.map((a) => [a.alias, a.to]));
  const kids = new Map<string, Category[]>();
  for (const c of categories) if (c.parent) kids.set(c.parent, [...(kids.get(c.parent) ?? []), c]);
  const top = categories.filter((c) => !c.parent);

  const resolve = (slug: string) => (bySlug.has(slug) ? slug : alias.has(slug) && bySlug.has(alias.get(slug)!) ? alias.get(slug) : undefined);
  const ancestors = (slug: string): string[] => {
    const out: string[] = [];
    let c = bySlug.get(slug);
    for (let guard = 0; c?.parent && guard < 16; guard++) {
      out.push(c.parent);
      c = bySlug.get(c.parent);
    }
    return out;
  };
  const rootOf = (slug: string) => {
    const s = resolve(slug);
    if (!s) return undefined;
    const a = ancestors(s);
    return a.length ? a[a.length - 1] : s;
  };

  return {
    all: [...top, ...categories.filter((c) => c.parent)],
    top,
    get: (slug) => bySlug.get(resolve(slug) ?? slug),
    resolve,
    children: (slug) => kids.get(resolve(slug) ?? slug) ?? [],
    rootOf,
    name(slug, short = false) {
      const c = bySlug.get(resolve(slug) ?? slug);
      return c ? (short ? c.short : c.name) : slug;
    },
    ofStory(story) {
      const out = new Set<string>();
      for (const raw of [story.category, ...(story.secondary ?? []), ...(story.subcategories ?? [])]) {
        const s = resolve(raw) ?? raw;
        out.add(s);
        for (const a of ancestors(s)) out.add(a);
      }
      return out;
    },
  };
}

/** The curated taxonomy (used until, or unless, the API provides one). */
export const DEFAULT_TAXONOMY = createTaxonomy(CATEGORIES, CATEGORY_ALIASES);
