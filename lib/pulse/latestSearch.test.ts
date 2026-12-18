import { describe, expect, it } from "vitest";
import { DEMO_EVENTS, DEMO_STORIES } from "./data/demoStories";
import { parseDateQuery } from "./dateQuery";
import { createNewsService, LATEST } from "./newsService";
import { originalLink } from "./sources";
import type { Story } from "./types";

const svc = createNewsService({ mode: "demo", stories: DEMO_STORIES, events: DEMO_EVENTS });
const ids = (text: string) => svc.search(text).stories.map((s) => s.id);

const NOW = Date.parse("2026-12-18T12:00:00Z");
const report = (id: string, hoursAgo: number): Story => {
  const publishedAt = new Date(NOW - hoursAgo * 3_600_000).toISOString();
  return {
    id, headline: `Report ${id}`, summary: "", category: "sports", countries: [], topics: [], significance: 2, impact: 2, origin: "ingested",
    date: { value: publishedAt.slice(0, 10), precision: "day" }, publishedAt,
    sources: [{ publisher: "Example News", url: `https://www.news.example/a/${id}`, kind: "publisher" }],
  };
};
const live = (reports: Story[], now = NOW) => createNewsService({ mode: "live", stories: [...DEMO_STORIES, ...reports], events: DEMO_EVENTS, now });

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

describe("searching old news", () => {
  it("by date", () => {
    expect(ids("26 December 2004")).toContain("tsunami-2004");
    expect(ids("July 1969")).toContain("apollo-11");
    expect(ids("20 July")).toContain("apollo-11");
    expect(ids("World Cup 2014")).toContain("world-cup-2014-final");
  });
  it("by any story's whole headline", () => {
    for (const s of DEMO_STORIES) expect(ids(s.headline)[0], s.headline).toBe(s.id);
  });
  it("offers the closest stories when nothing matches exactly", () => {
    const near = svc.search("28 December 2004");
    expect(near.exact).toBe(false);
    expect(near.stories.map((s) => s.id)).toContain("tsunami-2004");
    expect(svc.search("higgs boson zebra")).toMatchObject({ exact: false });
    expect(ids("higgs boson zebra")[0]).toBe("higgs-announcement");
    expect(ids("zzqqy")).toEqual([]);
  });
});

describe("latest news", () => {
  it("is the newest records until live reports arrive", () => {
    const latest = svc.query({ latest: true });
    expect(latest).toHaveLength(LATEST.min);
    expect(latest).toEqual(svc.query({ limit: LATEST.min }));
    expect(svc.isLatest("apollo-11")).toBe(false);
  });
  it("is only the last week's reports once there are enough", () => {
    const s = live([...Array.from({ length: 15 }, (_, i) => report(`r${i}`, i)), report("old", 24 * 8)]);
    const latest = s.query({ latest: true }).map((x) => x.id);
    expect(latest).toHaveLength(15);
    expect(latest[0]).toBe("r0");
    expect(latest).not.toContain("old");
    expect(s.search("report old").stories[0].id).toBe("old");
  });
  it("tops up a quiet week, newest first", () => {
    const latest = live([report("a", 1), report("b", 2)]).query({ latest: true });
    expect(latest).toHaveLength(LATEST.min);
    expect(latest.slice(0, 2).map((s) => s.id)).toEqual(["a", "b"]);
  });
  it("links each report to its article and the publisher's site", () => {
    expect(originalLink(report("a", 1))).toEqual({ publisher: "Example News", url: "https://www.news.example/a/a", site: "https://www.news.example", host: "news.example" });
  });
});
