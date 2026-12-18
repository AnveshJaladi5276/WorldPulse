import { describe, expect, it } from "vitest";
import { DEMO_EVENTS, DEMO_STORIES } from "./data/demoStories";
import { addDays, endOf, formatFuzzy, formatRange, startOf } from "./dates";
import { createNewsService } from "./newsService";
import { currentStreak, longestStreak, recordRead, week } from "./streak";

const svc = createNewsService({ mode: "demo", stories: DEMO_STORIES, events: DEMO_EVENTS });

describe("fuzzy dates", () => {
  it("never invents a day or month", () => {
    expect(formatFuzzy({ value: "2010-07", precision: "month" })).toBe("July 2010");
    expect(formatFuzzy({ value: "1970", precision: "year" })).toBe("1970");
    expect(formatFuzzy({ value: "2015-12-12", precision: "day" })).toBe("12 Dec 2015");
  });
  it("expands to the full span it could mean", () => {
    expect(startOf({ value: "2024-02", precision: "month" })).toBe("2024-02-01");
    expect(endOf({ value: "2024-02", precision: "month" })).toBe("2024-02-29");
    expect(endOf({ value: "1970", precision: "year" })).toBe("1970-12-31");
  });
  it("formats ranges compactly", () => {
    expect(formatRange({ value: "2017-07-07", precision: "day" }, { value: "2017-07-08", precision: "day" })).toBe("7–8 Jul 2017");
    expect(formatRange({ value: "2025-01-13", precision: "day" }, { value: "2025-02-26", precision: "day" })).toBe("13 Jan – 26 Feb 2025");
  });
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });
});

describe("news service", () => {
  it("lists newest first and sorts on request", () => {
    const all = svc.query();
    expect(all[0].id).toBe("nato-hague-2025");
    expect(svc.query({ sort: "oldest" })[0].id).toBe("un-founded");
    const top = svc.query({ sort: "significance" })[0];
    expect(top.significance + top.impact).toBe(10);
  });
  it("searches headline, topics, countries and categories (accent-insensitive)", () => {
    expect(svc.query({ text: "webb" }).map((s) => s.id)).toEqual(expect.arrayContaining(["webb-launch", "webb-first-images"]));
    expect(svc.query({ text: "tohoku" })[0].id).toBe("tohoku-2011");
    expect(svc.query({ text: "japan" }).length).toBeGreaterThanOrEqual(2);
    expect(svc.query({ text: "space astronomy" }).every((s) => svc.taxonomy.ofStory(s).has("space-astronomy"))).toBe(true);
  });
  it("filters by category, country, region and date range", () => {
    expect(svc.query({ category: "health-medicine" }).every((s) => svc.taxonomy.ofStory(s).has("health-medicine"))).toBe(true);
    expect(svc.query({ country: "IN" }).every((s) => s.countries.includes("IN"))).toBe(true);
    const africa = svc.query({ region: "africa" }).map((s) => s.id);
    expect(africa).toEqual(expect.arrayContaining(["mandela-released", "ebola-pheic"]));
    const in2010 = svc.query({ from: "2010-07-15", to: "2010-07-15" }).map((s) => s.id);
    expect(in2010).toContain("pakistan-floods-2010"); // month-precision story overlaps the day
    expect(svc.query({ from: "2020-01-01", to: "2020-12-31" }).every((s) => s.date.value.startsWith("2020"))).toBe(true);
  });
  it("suggests countries, categories, events, topics and stories", () => {
    const kinds = new Set(svc.suggest("spa", 30).map((s) => s.kind));
    for (const k of ["category", "topic", "story", "event", "country"]) expect(kinds.has(k as never), k).toBe(true);
    expect(svc.suggest("spa", 30).some((s) => s.kind === "country" && s.label === "Spain")).toBe(true);
    expect(svc.suggest("cannes").some((s) => s.kind === "place" && s.label === "Cannes · France")).toBe(true);
    expect(svc.suggest("nato").some((s) => s.kind === "organisation" && s.label.startsWith("NATO"))).toBe(true);
    expect(svc.suggest("melanesia").some((s) => s.kind === "region")).toBe(true);
    expect(svc.suggest("ind").some((s) => s.kind === "country" && s.label === "India")).toBe(true);
    expect(svc.suggest("x")).toEqual([]);
  });
  it("finds related stories through shared events and topics", () => {
    const r = svc.related(svc.story("webb-launch")!);
    expect(r[0].id).toBe("webb-first-images");
  });
  it("answers on-this-day only for day-precise dates", () => {
    expect(svc.onThisDay(7, 20).map((s) => s.id)).toEqual(["apollo-11"]);
    expect(svc.onThisDay(7, 1).map((s) => s.id)).not.toContain("pakistan-floods-2010");
  });
  it("summarises the dataset honestly", () => {
    const snap = svc.snapshot();
    expect(snap.stories).toBe(DEMO_STORIES.length);
    expect(snap.continents).toBe(6);
    expect(snap.firstYear).toBe(1945);
  });
});

describe("pulse streak", () => {
  const today = "2026-12-16";
  const full = (log: Record<string, string[]>, day: string) => ["a", "b", "c"].reduce((l, id) => recordRead(l, day, id), log);

  it("needs three distinct stories in a day", () => {
    let log = recordRead({}, today, "a");
    log = recordRead(log, today, "a"); // re-reading does not count twice
    log = recordRead(log, today, "b");
    expect(log[today]).toEqual(["a", "b"]);
    expect(currentStreak(log, today)).toBe(0);
    log = recordRead(log, today, "c");
    expect(currentStreak(log, today)).toBe(1);
  });
  it("counts consecutive days and keeps yesterday's streak alive until today ends", () => {
    let log = full({}, addDays(today, -1));
    log = full(log, addDays(today, -2));
    expect(currentStreak(log, today)).toBe(2);
    log = full(log, addDays(today, -4));
    expect(longestStreak(log)).toBe(2);
    expect(currentStreak(full({}, addDays(today, -2)), today)).toBe(0);
  });
  it("reports the last seven days", () => {
    const w = week(full({}, today), today);
    expect(w).toHaveLength(7);
    expect(w[6]).toEqual({ day: today, read: 3, complete: true });
  });
});
