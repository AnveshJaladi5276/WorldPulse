import { describe, expect, it } from "vitest";
import { addPage, type SearchResults } from "./archive";
import type { SearchPage } from "./api";
import { archiveParams } from "./archiveQuery";
import { DEMO_EVENTS, DEMO_STORIES } from "./data/demoStories";
import { parseDateQuery } from "./dateQuery";
import { addDays, localDay } from "./dates";
import { formatDays, inWindow, latestWindow } from "./latest";
import { createNewsService } from "./newsService";
import { originalLink } from "./sources";
import type { Story } from "./types";

const report = (id: string, published: Date, over: Partial<Story> = {}): Story => ({
  id, headline: `Report ${id}`, summary: "", category: "sports", countries: [], topics: [], significance: 2, impact: 2, origin: "ingested",
  date: { value: localDay(published), precision: "day" }, publishedAt: published.toISOString(), eventDated: false,
  sources: [{ publisher: "Example News", url: `https://www.news.example/a/${id}`, kind: "publisher" }],
  ...over,
});

describe("dates in the search bar", () => {
  const today = new Date(2026, 11, 18);
  const span = (t: string) => {
    const q = parseDateQuery(t, today);
    return [q.from, q.to];
  };
  it("reads the usual ways to write a day", () => {
    for (const t of ["26 December 2004", "26th of dec 2004", "December 26, 2004", "Dec 26 2004", "26/12/2004", "26-12-2004", "2004-12-26"]) expect(span(t), t).toEqual(["2004-12-26", "2004-12-26"]);
    expect(span("yesterday")).toEqual(["2026-12-17", "2026-12-17"]);
  });
  it("reads months and decades, and a day in any year", () => {
    expect(span("february 2024")).toEqual(["2024-02-01", "2024-02-29"]);
    expect(span("1990s")).toEqual(["1990-01-01", "1999-12-31"]);
    expect(parseDateQuery("20 July").monthDay).toBe("-07-20");
  });
  it("keeps the other words, and leaves things that aren't dates alone", () => {
    expect(parseDateQuery("tsunami december 2004").rest).toBe("tsunami");
    expect(parseDateQuery("World Cup 2014")).toMatchObject({ rest: "world cup", years: ["2014"] });
    expect(parseDateQuery("45/45/2020").from).toBeUndefined();
    expect(parseDateQuery("covid-19 may spread")).toEqual({ rest: "covid-19 may spread", years: [] });
  });
});

describe("the default feed", () => {
  const window = latestWindow("2026-12-18");
  const at = (day: number, h = 12, m = 0, s = 0) => new Date(2026, 11, day, h, m, s); // the reader's own clock
  it("covers today, yesterday and two days ago", () => {
    expect(window).toEqual({ from: "2026-12-16", to: "2026-12-18" });
    expect(latestWindow("2026-03-01")).toEqual({ from: "2026-02-27", to: "2026-03-01" });
  });
  it("goes by local calendar days, not by 72 hours", () => {
    expect(inWindow(report("a", at(16, 0, 0, 0)), window)).toBe(true);
    expect(inWindow(report("b", at(15, 23, 59, 59)), window)).toBe(false);
    expect(inWindow(report("c", at(18, 23, 59)), window)).toBe(true);
    expect(inWindow(report("four", at(14)), window)).toBe(false);
  });
  it("goes by publication, not by the event's date", () => {
    expect(inWindow(report("anniversary", at(18), { date: { value: "2006-07-11", precision: "day" }, eventDated: true }), window)).toBe(true);
    // A curated record has no publication time, whatever the date of its event.
    expect(inWindow({}, window)).toBe(false);
    expect(DEMO_STORIES.filter((s) => inWindow(s, latestWindow(localDay())))).toEqual([]);
  });
  it("is newest published first, whatever the events' dates", () => {
    const svc = createNewsService({
      stories: [report("old-event", at(18), { date: { value: "2006", precision: "year" } }), report("b", at(16)), report("a", at(17))],
      events: DEMO_EVENTS,
    });
    expect(svc.query().map((s) => s.id)).toEqual(["old-event", "a", "b"]);
  });
  it("says which days it covers", () => {
    expect(formatDays(window)).toBe("16–18 December 2026");
    expect(formatDays({ from: "2026-11-30", to: "2026-12-02" })).toBe("30 November – 2 December 2026");
    expect(formatDays({ from: "2026-12-30", to: addDays("2026-12-30", 2) })).toBe("30 December 2026 – 1 January 2027");
  });
  it("links each report to its article and the publisher's site", () => {
    expect(originalLink(report("a", at(18)))).toEqual({ publisher: "Example News", url: "https://www.news.example/a/a", site: "https://www.news.example", host: "news.example" });
  });
});

describe("historical search", () => {
  const today = new Date(2026, 11, 18);
  const params = (q: Parameters<typeof archiveParams>[0]) => Object.fromEntries(new URLSearchParams(archiveParams(q, today, "Asia/Kolkata")));
  it("sends typed dates as dates and the rest as words", () => {
    expect(params({ text: "Tsunami December 2004" })).toEqual({ q: "tsunami", from: "2004-12-01", to: "2004-12-31", tz: "Asia/Kolkata" });
    expect(params({ text: "20 July" })).toEqual({ monthDay: "07-20", tz: "Asia/Kolkata" });
    expect(params({ text: "World Cup 2014", sort: "relevance" })).toEqual({ q: "world cup", year: "2014", sort: "relevance", tz: "Asia/Kolkata" });
  });
  it("combines a typed date with picked days, and sends the date that is meant", () => {
    expect(params({ text: "1990s", from: "1995-01-01", dateField: "published" })).toMatchObject({ from: "1995-01-01", to: "1999-12-31", dateField: "published" });
    expect(params({ from: "2004-01-01", dateField: "any", country: "IN" })).toEqual({ from: "2004-01-01", country: "IN", tz: "Asia/Kolkata" });
  });
  it("adds pages without repeating a story", () => {
    const s = (id: string) => report(id, today);
    const page = (items: Story[]): SearchPage => ({ items, total: 5, limit: 2, offset: 2, match: "exact", discovery: { needed: false, available: false } });
    const first: SearchResults = { ...page([s("a"), s("b")]), read: 2, more: "idle" };
    const r = addPage(first, page([s("b"), s("c")]));
    expect(r.items.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(r.read).toBe(4);
  });
});
