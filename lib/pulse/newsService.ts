import { parseDateQuery } from "./dateQuery";
import { endOf, startOf } from "./dates";
import { DEFAULT_GEOGRAPHY, type Geography } from "./geo";
import { sourceStatus } from "./sources";
import { DEFAULT_TAXONOMY, type Taxonomy } from "./taxonomy";
import { plainWords, startsWord } from "./text";
import type { PulseEvent, RegionId, SearchSuggestion, Story, StoryQuery } from "./types";

export interface NewsDataset {
  /** The latest news (see latest.ts). Older stories are never loaded here: see archive.ts. */
  stories: Story[];
  /** Every tracked event (titles and timelines, not their stories). */
  events: PulseEvent[];
  /** The category tree to use (the API's); defaults to the curated one. */
  taxonomy?: Taxonomy;
  /** Regions, countries, places and organisations (the API's); defaults to the bundled ones. */
  geography?: Geography;
}

export interface TopicCount {
  topic: string;
  count: number;
  score: number;
}

const FILLER = new Set("a an and the of in on at to for from by with about news latest is was were are what when where".split(" "));
/** The words of a search, without punctuation or filler ("news about …"), unless that is all there is. */
function termsOf(text: string): string[] {
  const all = plainWords(text).split(" ").filter(Boolean);
  const words = all.filter((t) => !FILLER.has(t));
  return words.length ? words : all;
}

function haystack(s: Story, tax: Taxonomy, geo: Geography): string {
  return plainWords(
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

/** When the story was published; a curated record has no publication time, so when it happened. */
const when = (s: Story) => s.publishedAt ?? endOf(s.date);

/** The dashboard's latest feed, held in memory. Searching older news goes to the API (archive.ts). */
export function createNewsService(data: NewsDataset) {
  const taxonomy = data.taxonomy ?? DEFAULT_TAXONOMY;
  const geo = data.geography ?? DEFAULT_GEOGRAPHY;
  const regionsOf = new Map(data.stories.map((s) => [s.id, geo.regionsOf(s)]));
  const placesOf = new Map(data.stories.map((s) => [s.id, geo.placesOf(s)]));
  const cats = new Map(data.stories.map((s) => [s.id, taxonomy.ofStory(s)]));
  const byId = new Map(data.stories.map((s) => [s.id, s]));
  const eventById = new Map(data.events.map((e) => [e.id, e]));
  const index = new Map(data.stories.map((s) => [s.id, haystack(s, taxonomy, geo)]));
  const newestFirst = [...data.stories].sort((a, b) => when(b).localeCompare(when(a)));

  function query(q: StoryQuery = {}): Story[] {
    // A date in the text filters by date; the other words must all appear in the story.
    const typed = q.text ? parseDateQuery(q.text) : undefined;
    const terms = typed?.rest ? termsOf(typed.rest) : [];
    // Old slugs still work; an unknown slug matches nothing rather than everything.
    const category = q.category ? (taxonomy.resolve(q.category) ?? q.category) : undefined;
    const subcategory = q.subcategory ? (taxonomy.resolve(q.subcategory) ?? q.subcategory) : undefined;
    let out = newestFirst.filter((s) => {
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
      if (typed) {
        const h = index.get(s.id)!;
        if (typed.from && (endOf(s.endDate ?? s.date) < typed.from || startOf(s.date) > typed.to!)) return false;
        if (typed.monthDay && !(s.date.precision === "day" && s.date.value.endsWith(typed.monthDay))) return false;
        if (!typed.years.every((y) => h.includes(y) || (startOf(s.date) <= `${y}-12-31` && endOf(s.endDate ?? s.date) >= `${y}-01-01`))) return false;
        // Words are matched from their start, so "putin" isn't found in "computing".
        if (!terms.every((t) => ` ${h}`.includes(` ${t}`))) return false;
      }
      return true;
    });
    if (q.sort === "oldest") out = [...out].reverse();
    if (q.sort === "significance")
      out = [...out].sort((a, b) => b.significance + b.impact - (a.significance + a.impact) || when(b).localeCompare(when(a)));
    return q.limit ? out.slice(0, q.limit) : out;
  }

  /** Matches among places, subjects, events and the latest news; older stories are suggested by the API. */
  function suggest(text: string, limit = 8): SearchSuggestion[] {
    const t = plainWords(text);
    if (t.length < 2) return [];
    const is = (name?: string) => !!name && plainWords(name) === t;
    const out: SearchSuggestion[] = [];
    for (const c of geo.countries) if (startsWord(c.name, t) || c.aliases?.some(is)) out.push({ kind: "country", label: c.name, target: { view: "explore", params: { country: c.code } } });
    for (const r of geo.subregions()) if (startsWord(r.name, t)) out.push({ kind: "region", label: r.name, target: { view: "explore", params: { region: r.id } } });
    for (const p of geo.places)
      if (startsWord(p.name, t) || p.aliases?.some(is))
        out.push({ kind: "place", label: `${p.name} · ${geo.countryName(p.country)}`, target: { view: "explore", params: { country: p.country, place: p.id } } });
    for (const o of geo.organisations)
      if (startsWord(o.name, t) || is(o.acronym))
        out.push({ kind: "organisation", label: o.acronym ? `${o.acronym} · ${o.name}` : o.name, target: { view: "explore", params: { organisation: o.id } } });
    for (const c of taxonomy.all)
      if (startsWord(c.name, t)) {
        const root = taxonomy.rootOf(c.slug)!;
        const params: Record<string, string> = c.parent ? { category: root, subcategory: c.slug } : { category: c.slug };
        out.push({ kind: "category", label: c.parent ? `${c.name} · ${taxonomy.name(root, true)}` : c.name, target: { view: "explore", params } });
      }
    for (const e of data.events) if (startsWord(e.title, t)) out.push({ kind: "event", label: e.title, target: { view: "intelligence", params: { event: e.id } } });
    const topics = new Set<string>();
    for (const s of data.stories) for (const tp of s.topics) if (startsWord(tp, t)) topics.add(tp);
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
      .filter((s) => s.id !== story.id)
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
      .sort((a, b) => b.score - a.score || when(b.s).localeCompare(when(a.s)));
    return scored.slice(0, limit).map((x) => x.s);
  }

  return {
    query,
    suggest,
    story: (id: string) => byId.get(id),
    events: () => data.events,
    /** Events with a story in the latest news; the others are found by searching. */
    latestEvents: () => data.events.filter((e) => data.stories.some((s) => s.eventId === e.id)),
    event: (id: string) => eventById.get(id),
    topicCounts,
    related,
    regions: geo.continents,
    taxonomy,
    geo,
    /** Stories per category slug (primary, secondary or via a subcategory). */
    categoryCounts(): Map<string, number> {
      const m = new Map<string, number>();
      for (const set of cats.values()) for (const c of set) m.set(c, (m.get(c) ?? 0) + 1);
      return m;
    },
  };
}

export type NewsService = ReturnType<typeof createNewsService>;
