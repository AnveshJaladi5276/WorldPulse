import { CATEGORIES, CATEGORY_BY_SLUG } from "./data/categories";
import { COUNTRIES, COUNTRY_BY_CODE, REGIONS } from "./data/geography";
import { endOf, startOf, yearOf } from "./dates";
import type { PulseEvent, RegionId, SearchSuggestion, Story, StoryQuery } from "./types";

export interface NewsDataset {
  /** "demo" until the FastAPI news API (fed by n8n) is connected. Shown in the UI. */
  mode: "demo" | "live";
  stories: Story[];
  events: PulseEvent[];
}

export interface TopicCount {
  topic: string;
  count: number;
  score: number;
}

const norm = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function haystack(s: Story): string {
  return norm(
    [
      s.headline,
      s.summary,
      ...s.topics,
      CATEGORY_BY_SLUG.get(s.category)?.name ?? "",
      ...s.countries.map((c) => COUNTRY_BY_CODE.get(c)?.name ?? c),
      ...s.sources.map((x) => x.publisher),
    ].join(" "),
  );
}

export const storyRegions = (s: Story): Set<RegionId> =>
  new Set(s.countries.map((c) => COUNTRY_BY_CODE.get(c)?.region).filter(Boolean) as RegionId[]);

/**
 * All reads go through this service. The demo dataset is in memory; a live dataset would come
 * from the backend with the same shapes, so components never touch raw data.
 */
export function createNewsService(data: NewsDataset) {
  const byId = new Map(data.stories.map((s) => [s.id, s]));
  const eventById = new Map(data.events.map((e) => [e.id, e]));
  const index = new Map(data.stories.map((s) => [s.id, haystack(s)]));
  const newestFirst = [...data.stories].sort((a, b) => endOf(b.date).localeCompare(endOf(a.date)));

  function query(q: StoryQuery = {}): Story[] {
    const terms = q.text ? norm(q.text).split(/\s+/).filter(Boolean) : [];
    let out = newestFirst.filter((s) => {
      if (q.category && s.category !== q.category) return false;
      if (q.country && !s.countries.includes(q.country)) return false;
      if (q.region && !storyRegions(s).has(q.region)) return false;
      // Date ranges match any overlap, so "July 2010" is found by a search for 15 July 2010.
      if (q.from && endOf(s.endDate ?? s.date) < q.from) return false;
      if (q.to && startOf(s.date) > q.to) return false;
      if (terms.length) {
        const h = index.get(s.id)!;
        if (!terms.every((t) => h.includes(t))) return false;
      }
      return true;
    });
    if (q.sort === "oldest") out = [...out].reverse();
    if (q.sort === "significance")
      out = [...out].sort((a, b) => b.significance + b.impact - (a.significance + a.impact) || endOf(b.date).localeCompare(endOf(a.date)));
    return q.limit ? out.slice(0, q.limit) : out;
  }

  function suggest(text: string, limit = 8): SearchSuggestion[] {
    const t = norm(text.trim());
    if (t.length < 2) return [];
    const out: SearchSuggestion[] = [];
    for (const c of COUNTRIES) if (norm(c.name).includes(t)) out.push({ kind: "country", label: c.name, target: { view: "explore", params: { country: c.code } } });
    for (const c of CATEGORIES) if (norm(c.name).includes(t)) out.push({ kind: "category", label: c.name, target: { view: "explore", params: { category: c.slug } } });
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
      .filter((s) => s.id !== story.id)
      .map((s) => {
        let score = 0;
        if (story.eventId && s.eventId === story.eventId) score += 5;
        score += s.topics.filter((t) => story.topics.includes(t)).length * 2;
        if (s.category === story.category) score += 1;
        if (s.countries.some((c) => story.countries.includes(c))) score += 1;
        return { s, score };
      })
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score || endOf(b.s.date).localeCompare(endOf(a.s.date)));
    return scored.slice(0, limit).map((x) => x.s);
  }

  function snapshot() {
    const countries = new Set(data.stories.flatMap((s) => s.countries));
    const regions = new Set(data.stories.flatMap((s) => [...storyRegions(s)]));
    const years = data.stories.map((s) => yearOf(s.date));
    return {
      stories: data.stories.length,
      events: data.events.length,
      countries: countries.size,
      continents: regions.size,
      categories: new Set(data.stories.map((s) => s.category)).size,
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
    suggest,
    story: (id: string) => byId.get(id),
    events: () => data.events,
    event: (id: string) => eventById.get(id),
    eventStories: (id: string) => newestFirst.filter((s) => s.eventId === id),
    topicCounts,
    related,
    snapshot,
    years,
    onThisDay,
    thisMonthInHistory,
    regions: REGIONS,
  };
}

export type NewsService = ReturnType<typeof createNewsService>;
