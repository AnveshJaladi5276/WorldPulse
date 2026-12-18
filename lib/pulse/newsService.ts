import { monthSpan, parseDateQuery } from "./dateQuery";
import { endOf, startOf, yearOf } from "./dates";
import { DEFAULT_GEOGRAPHY, type Geography } from "./geo";
import { sourceStatus } from "./sources";
import { DEFAULT_TAXONOMY, type Taxonomy } from "./taxonomy";
import type { PulseEvent, RegionId, SearchSuggestion, Story, StoryQuery } from "./types";

export interface NewsDataset {
  /** "demo" until the FastAPI news API (fed by n8n) is connected. Shown in the UI. */
  mode: "demo" | "live";
  stories: Story[];
  events: PulseEvent[];
  /** The category tree to use (the API's in live mode); defaults to the curated one. */
  taxonomy?: Taxonomy;
  /** Regions, countries, places and organisations (the API's in live mode); defaults to the bundled ones. */
  geography?: Geography;
  /** When the data was loaded (ms): the "latest" window counts back from here. */
  now?: number;
}

/**
 * The latest news, which is all the dashboard shows until the reader searches: reports published in
 * the last `days`, topped up with the newest records so there are always at least `min`.
 */
export const LATEST = { days: 7, min: 12 } as const;

export interface SearchResult {
  stories: Story[];
  /** False when nothing matched everything that was typed and these are the closest stories. */
  exact: boolean;
}

export interface TopicCount {
  topic: string;
  count: number;
  score: number;
}

const norm = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const FILLER = new Set("a an and the of in on at to for from by with about news latest is was were are what when where".split(" "));
/** The words of a search, without punctuation or filler ("news about …"), unless that is all there is. */
function termsOf(text: string): string[] {
  const all = norm(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const words = all.filter((t) => !FILLER.has(t));
  return words.length ? words : all;
}

function haystack(s: Story, tax: Taxonomy, geo: Geography): string {
  return norm(
    [
      s.headline,
      s.summary,
      ...s.topics,
      ...[...tax.ofStory(s)].map((c) => tax.name(c)),
      ...s.countries.map((c) => geo.countryName(c)),
      ...[...geo.placesOf(s)].flatMap((id) => {
        const p = geo.place(id);
        return p ? [p.name, ...(p.aliases ?? [])] : [];
      }),
      ...(s.organisations ?? []).flatMap((id) => {
        const o = geo.organisation(id);
        return o ? [o.name, o.acronym ?? ""] : [];
      }),
      ...s.sources.map((x) => x.publisher),
    ].join(" "),
  );
}

/** Continents and subregions a story is in. */
export const storyRegions = (s: Story, geo: Geography = DEFAULT_GEOGRAPHY): Set<RegionId> => geo.regionsOf(s);

/**
 * All reads go through this service. The demo dataset is in memory; a live dataset would come
 * from the backend with the same shapes, so components never touch raw data.
 */
export function createNewsService(data: NewsDataset) {
  const taxonomy = data.taxonomy ?? DEFAULT_TAXONOMY;
  const geo = data.geography ?? DEFAULT_GEOGRAPHY;
  const regionsOf = new Map(data.stories.map((s) => [s.id, geo.regionsOf(s)]));
  const placesOf = new Map(data.stories.map((s) => [s.id, geo.placesOf(s)]));
  const cats = new Map(data.stories.map((s) => [s.id, taxonomy.ofStory(s)]));
  const byId = new Map(data.stories.map((s) => [s.id, s]));
  const eventById = new Map(data.events.map((e) => [e.id, e]));
  const index = new Map(data.stories.map((s) => [s.id, haystack(s, taxonomy, geo)]));
  const newestFirst = [...data.stories].sort((a, b) => endOf(b.date).localeCompare(endOf(a.date)) || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  const since = data.now === undefined ? Infinity : data.now - LATEST.days * 86_400_000;
  const recent = newestFirst.filter((s) => s.publishedAt && new Date(s.publishedAt).getTime() >= since);
  const latest = new Set([...recent, ...(recent.length < LATEST.min ? newestFirst.slice(0, LATEST.min) : [])].map((s) => s.id));

  function query(q: StoryQuery = {}): Story[] {
    // A date in the text filters by date; the other words must all appear in the story.
    const when = q.text ? parseDateQuery(q.text) : undefined;
    const terms = when?.rest ? termsOf(when.rest) : [];
    // Old slugs still work; an unknown slug matches nothing rather than everything.
    const category = q.category ? (taxonomy.resolve(q.category) ?? q.category) : undefined;
    const subcategory = q.subcategory ? (taxonomy.resolve(q.subcategory) ?? q.subcategory) : undefined;
    let out = newestFirst.filter((s) => {
      if (q.latest && !latest.has(s.id)) return false;
      if (category && !cats.get(s.id)!.has(category)) return false;
      if (subcategory && !cats.get(s.id)!.has(subcategory)) return false;
      if (q.country && !s.countries.includes(q.country)) return false;
      if (q.region && !regionsOf.get(s.id)!.has(q.region)) return false;
      if (q.place && !placesOf.get(s.id)!.has(q.place)) return false;
      if (q.organisation && !(s.organisations ?? []).includes(geo.resolveOrganisation(q.organisation) ?? q.organisation)) return false;
      if (q.publisher && !s.sources.some((l) => l.publisher.toLowerCase() === q.publisher!.toLowerCase())) return false;
      if (q.verification && sourceStatus(s) !== q.verification) return false;
      // Date ranges match any overlap, so "July 2010" is found by a search for 15 July 2010.
      if (q.from && endOf(s.endDate ?? s.date) < q.from) return false;
      if (q.to && startOf(s.date) > q.to) return false;
      if (when) {
        const h = index.get(s.id)!;
        if (when.from && (endOf(s.endDate ?? s.date) < when.from || startOf(s.date) > when.to!)) return false;
        if (when.monthDay && !(s.date.precision === "day" && s.date.value.endsWith(when.monthDay))) return false;
        if (!when.years.every((y) => h.includes(y) || (startOf(s.date) <= `${y}-12-31` && endOf(s.endDate ?? s.date) >= `${y}-01-01`))) return false;
        if (!terms.every((t) => h.includes(t))) return false;
      }
      return true;
    });
    if (q.sort === "oldest") out = [...out].reverse();
    if (q.sort === "significance")
      out = [...out].sort((a, b) => b.significance + b.impact - (a.significance + a.impact) || endOf(b.date).localeCompare(endOf(a.date)));
    return q.limit ? out.slice(0, q.limit) : out;
  }

  /**
   * The search bar: a date, a headline or any words. Stories whose headline has every word come
   * first, then the newest. When nothing matches it all, the closest stories: the same month or
   * year for a date, else the stories sharing at least half of the words.
   */
  function search(text: string, filters: Omit<StoryQuery, "text" | "limit"> = {}): SearchResult {
    const when = parseDateQuery(text);
    const terms = when.rest ? termsOf(when.rest) : [];
    const hits = query({ ...filters, text });
    if (hits.length) {
      if (filters.sort || !terms.length) return { stories: hits, exact: true };
      const inHeadline = (s: Story) => terms.every((t) => norm(s.headline).includes(t));
      return { stories: [...hits.filter(inHeadline), ...hits.filter((s) => !inHeadline(s))], exact: true };
    }
    if (when.from && when.from === when.to) {
      const year = when.from.slice(0, 4);
      for (const span of [monthSpan(when.from), { from: `${year}-01-01`, to: `${year}-12-31` }]) {
        const near = query({ ...filters, text: when.rest || undefined, ...span });
        if (near.length) return { stories: near, exact: false };
      }
    }
    const words = [...terms, ...when.years].filter((t) => t.length >= 3);
    if (words.length < 2) return { stories: [], exact: false };
    const scored = query(filters)
      .map((s) => ({ s, n: words.filter((t) => index.get(s.id)!.includes(t)).length }))
      .filter((x) => x.n >= Math.ceil(words.length / 2))
      .sort((a, b) => b.n - a.n);
    return { stories: scored.slice(0, 12).map((x) => x.s), exact: false };
  }

  function suggest(text: string, limit = 8): SearchSuggestion[] {
    const t = norm(text.trim());
    if (t.length < 2) return [];
    const out: SearchSuggestion[] = [];
    for (const c of geo.countries) if (norm(c.name).includes(t)) out.push({ kind: "country", label: c.name, target: { view: "explore", params: { country: c.code } } });
    for (const r of geo.subregions()) if (norm(r.name).includes(t)) out.push({ kind: "region", label: r.name, target: { view: "explore", params: { region: r.id } } });
    for (const p of geo.places)
      if (norm(p.name).includes(t) || p.aliases?.some((a) => norm(a) === t))
        out.push({ kind: "place", label: `${p.name} · ${geo.countryName(p.country)}`, target: { view: "explore", params: { country: p.country, place: p.id } } });
    for (const o of geo.organisations)
      if (norm(o.name).includes(t) || (o.acronym && norm(o.acronym) === t))
        out.push({ kind: "organisation", label: o.acronym ? `${o.acronym} · ${o.name}` : o.name, target: { view: "explore", params: { organisation: o.id } } });
    for (const c of taxonomy.all)
      if (norm(c.name).includes(t)) {
        const root = taxonomy.rootOf(c.slug)!;
        const params: Record<string, string> = c.parent ? { category: root, subcategory: c.slug } : { category: c.slug };
        out.push({ kind: "category", label: c.parent ? `${c.name} · ${taxonomy.name(root, true)}` : c.name, target: { view: "explore", params } });
      }
    for (const e of data.events) if (norm(e.title).includes(t)) out.push({ kind: "event", label: e.title, target: { view: "intelligence", params: { event: e.id } } });
    const topics = new Set<string>();
    for (const s of data.stories) for (const tp of s.topics) if (norm(tp).includes(t)) topics.add(tp);
    for (const tp of topics) out.push({ kind: "topic", label: tp, target: { view: "explore", params: { q: tp } } });
    for (const s of query({ text, limit: 5 })) out.push({ kind: "story", label: s.headline, target: { view: "story", params: { id: s.id } } });
    return out.slice(0, limit);
  }

  function topicCounts(stories: Story[]): TopicCount[] {
    const m = new Map<string, TopicCount>();
    for (const s of stories)
      for (const topic of s.topics) {
        const c = m.get(topic) ?? { topic, count: 0, score: 0 };
        c.count += 1;
        c.score += s.significance + s.impact;
        m.set(topic, c);
      }
    return [...m.values()].sort((a, b) => b.score - a.score || b.count - a.count || a.topic.localeCompare(b.topic));
  }

  function related(story: Story, limit = 4): Story[] {
    const scored = data.stories
      // Beside a latest story, only other latest news; an older story was searched for.
      .filter((s) => s.id !== story.id && (!latest.has(story.id) || latest.has(s.id)))
      .map((s) => {
        let score = 0;
        if (story.eventId && s.eventId === story.eventId) score += 5;
        score += s.topics.filter((t) => story.topics.includes(t)).length * 2;
        if (s.category === story.category) score += 1;
        if ((s.subcategories ?? []).some((c) => story.subcategories?.includes(c))) score += 1;
        if (s.countries.some((c) => story.countries.includes(c))) score += 1;
        return { s, score };
      })
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score || endOf(b.s.date).localeCompare(endOf(a.s.date)));
    return scored.slice(0, limit).map((x) => x.s);
  }

  function snapshot() {
    const countries = new Set(data.stories.flatMap((s) => s.countries));
    const regions = new Set(data.stories.flatMap((s) => [...regionsOf.get(s.id)!].filter((r) => (geo.region(r)?.kind ?? "continent") === "continent")));
    const years = data.stories.map((s) => yearOf(s.date));
    return {
      stories: data.stories.length,
      events: data.events.length,
      countries: countries.size,
      continents: regions.size,
      categories: new Set(data.stories.flatMap((s) => [...cats.get(s.id)!].filter((c) => !taxonomy.get(c)?.parent))).size,
      firstYear: Math.min(...years),
      lastYear: Math.max(...years),
    };
  }

  /** Year → count, newest first (archive browsing). */
  function years(): { year: number; count: number }[] {
    const m = new Map<number, number>();
    for (const s of data.stories) m.set(yearOf(s.date), (m.get(yearOf(s.date)) ?? 0) + 1);
    return [...m.entries()].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);
  }

  /** Stories whose known date falls on this month and day in any year (day precision only). */
  function onThisDay(month: number, day: number): Story[] {
    const key = `-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return data.stories.filter((s) => s.date.precision === "day" && s.date.value.endsWith(key)).sort((a, b) => a.date.value.localeCompare(b.date.value));
  }

  /** Stories in the same calendar month, any year: a softer "this time in history". */
  function thisMonthInHistory(month: number): Story[] {
    const m = `-${String(month).padStart(2, "0")}`;
    return data.stories.filter((s) => s.date.precision !== "year" && s.date.value.slice(4, 7) === m).sort((a, b) => b.date.value.localeCompare(a.date.value));
  }

  return {
    mode: data.mode,
    query,
    search,
    /** True for what the dashboard shows without searching. */
    isLatest: (id: string) => latest.has(id),
    suggest,
    story: (id: string) => byId.get(id),
    events: () => data.events,
    /** Events with a story in the latest news; the others are found by searching. */
    latestEvents: () => data.events.filter((e) => data.stories.some((s) => s.eventId === e.id && latest.has(s.id))),
    event: (id: string) => eventById.get(id),
    eventStories: (id: string) => newestFirst.filter((s) => s.eventId === id),
    topicCounts,
    related,
    snapshot,
    years,
    onThisDay,
    thisMonthInHistory,
    regions: geo.continents,
    taxonomy,
    geo,
    /** Stories per country, continent/subregion, place (with its parents) and organisation. */
    geoCounts() {
      const country = new Map<string, number>();
      const region = new Map<string, number>();
      const place = new Map<string, number>();
      const organisation = new Map<string, number>();
      const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
      for (const s of data.stories) {
        for (const c of new Set(s.countries)) add(country, c);
        for (const r of regionsOf.get(s.id)!) add(region, r);
        for (const p of placesOf.get(s.id)!) add(place, p);
        for (const o of new Set(s.organisations ?? [])) add(organisation, o);
      }
      return { country, region, place, organisation };
    },
    /** Stories per category slug (primary, secondary or via a subcategory). */
    categoryCounts(latestOnly = false): Map<string, number> {
      const m = new Map<string, number>();
      for (const [id, set] of cats) if (!latestOnly || latest.has(id)) for (const c of set) m.set(c, (m.get(c) ?? 0) + 1);
      return m;
    },
  };
}

export type NewsService = ReturnType<typeof createNewsService>;
