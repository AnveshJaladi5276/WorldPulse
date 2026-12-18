import { describe, expect, it } from "vitest";
import { DEMO_EVENTS, DEMO_STORIES, RAW_SOURCES } from "./data/demoStories";
import { PUBLISHERS } from "./data/publishers";
import { SOURCE_AUDIT } from "./data/sourceAudit";
import { createNewsService } from "./newsService";
import {
  backgroundSources,
  isVerified,
  isWikipedia,
  monogram,
  originalSources,
  readLabel,
  roleOf,
  shortUrl,
  sourceMeta,
  sourceStatus,
} from "./sources";
import type { SourceLink } from "./types";

const svc = createNewsService({ mode: "demo", stories: DEMO_STORIES, events: DEMO_EVENTS });
const links = DEMO_STORIES.flatMap((s) => s.sources.map((l) => ({ story: s.id, ...l })));
const nasa: SourceLink = { publisher: "NASA", url: "https://www.nasa.gov/mission/apollo-11/", kind: "official", role: "primary" };
const checked = { on: "2026-12-17", method: "browser" } as const;

describe("demo story sources follow the source rules", () => {
  it("uses only http(s) links, never twice in one story", () => {
    for (const l of links) expect(new URL(l.url).protocol, l.url).toMatch(/^https?:$/);
    for (const s of DEMO_STORIES) expect(new Set(s.sources.map((l) => l.url)).size, s.id).toBe(s.sources.length);
  });

  it("never lists Wikipedia as an original source", () => {
    for (const l of links.filter((x) => isWikipedia(x.url))) expect(l.role, l.story).toBe("background");
    for (const s of DEMO_STORIES) for (const l of originalSources(s)) expect(isWikipedia(l.url), s.id).toBe(false);
  });

  it("records a headline, author or date only for a page that was checked", () => {
    for (const l of links) {
      if (l.headline !== undefined || l.author !== undefined || l.published !== undefined) {
        expect(l.verification, l.url).toBe("verified");
        expect(l.checked, l.url).toBeDefined();
      }
      if (l.headline !== undefined) expect(l.headline.trim(), l.url).not.toBe("");
      if (l.verification === "verified") expect(l.checked, l.url).toBeDefined();
    }
  });

  it("knows every publisher it links to", () => {
    const names = new Set(PUBLISHERS.map((p) => p.name));
    for (const l of links) {
      expect(names.has(l.publisher), l.publisher).toBe(true);
      expect(l.publisherType, l.publisher).toBe(PUBLISHERS.find((p) => p.name === l.publisher)!.type);
    }
  });

  it("marks only audited stories as verified; the rest still need verification", () => {
    for (const s of DEMO_STORIES) expect(sourceStatus(s), s.id).toBe(SOURCE_AUDIT[s.id] ? "verified" : "needs-verification");
  });
});

describe("source audit", () => {
  const byId = new Map(DEMO_STORIES.map((s) => [s.id, s]));
  const raw = new Map(RAW_SOURCES.map(([id, links]) => [id, links]));

  it("audits real stories, each with at least one read original source", () => {
    for (const [id, entry] of Object.entries(SOURCE_AUDIT)) {
      expect(byId.has(id), id).toBe(true);
      expect(entry.sources.length, id).toBeGreaterThan(0);
      for (const l of entry.sources) {
        expect(isVerified(l), l.url).toBe(true);
        expect(roleOf(l), l.url).not.toBe("background");
        expect(l.headline?.trim(), l.url).toBeTruthy();
      }
    }
  });

  it("never deletes an earlier link: it stays, as background if it was moved", () => {
    for (const s of DEMO_STORIES) for (const l of raw.get(s.id)!) expect(s.sources.some((x) => x.url === l.url), `${s.id} ${l.url}`).toBe(true);
    for (const [id, entry] of Object.entries(SOURCE_AUDIT))
      for (const u of entry.background ?? []) expect(roleOf(byId.get(id)!.sources.find((l) => l.url === u)!), u).toBe("background");
  });

  // Posted at 11:58 PM on 30 June 2017, two minutes before the tax took effect.
  const JUST_BEFORE = new Set(["https://pib.gov.in/PressReleasePage.aspx?PRID=1494290"]);

  it("has no report dated before the event it reports", () => {
    for (const [id, entry] of Object.entries(SOURCE_AUDIT))
      for (const l of entry.sources) if (l.published && !JUST_BEFORE.has(l.url)) expect(l.published.value >= byId.get(id)!.date.value.slice(0, l.published.value.length), l.url).toBe(true);
  });
});

describe("source helpers", () => {
  it("treats Wikipedia and reference links as background whatever role was sent", () => {
    expect(roleOf({ publisher: "Wikipedia", url: "https://fr.wikipedia.org/wiki/X", kind: "publisher", role: "primary" })).toBe("background");
    expect(roleOf({ publisher: "Encyclopaedia", url: "https://example.org/x", kind: "reference" })).toBe("background");
    expect(roleOf({ publisher: "NASA", url: "https://www.nasa.gov/", kind: "official" })).toBe("primary"); // older records without a role
    expect(isWikipedia("https://notwikipedia.org/x")).toBe(false);
  });

  it("lists primary sources before independent reports and keeps background apart", () => {
    const story = {
      sources: [
        { publisher: "Wikipedia", url: "https://en.wikipedia.org/wiki/X", kind: "reference" },
        { publisher: "BBC", url: "https://www.bbc.com/news/x", kind: "publisher", role: "secondary" },
        nasa,
      ] as SourceLink[],
    };
    expect(originalSources(story).map((l) => l.publisher)).toEqual(["NASA", "BBC"]);
    expect(backgroundSources(story).map((l) => l.publisher)).toEqual(["Wikipedia"]);
  });

  it("derives the story status from checked original sources only", () => {
    const wiki: SourceLink = { publisher: "Wikipedia", url: "https://en.wikipedia.org/wiki/X", kind: "reference", verification: "verified", checked };
    expect(sourceStatus({ sources: [wiki] })).toBe("needs-verification"); // background never counts
    expect(sourceStatus({ sources: [{ ...nasa, verification: "verified" }] })).toBe("needs-verification"); // no recorded check
    expect(sourceStatus({ sources: [{ ...nasa, verification: "verified", checked }] })).toBe("verified");
    expect(sourceStatus({ sources: [{ ...nasa, verification: "verified", checked }, { ...nasa, url: "https://www.bbc.com/x" }] })).toBe("partly-verified");
  });

  it("labels links by what they are", () => {
    expect(readLabel({ ...nasa, sourceType: "news-report" })).toBe("Read original report");
    expect(readLabel({ ...nasa, sourceType: "press-release" })).toBe("Read original document");
    expect(readLabel(nasa)).toBe("Open official page");
    expect(sourceMeta({ ...nasa, sourceType: "official-document", published: { value: "2025-06-25", precision: "day" } })).toBe("Official document · 25 June 2025");
    expect(sourceMeta({ ...nasa, sourceType: "news-report", published: { value: "1969-07", precision: "month" }, author: "J. Doe" })).toBe("News report · July 1969 · By J. Doe");
    expect(shortUrl("https://www.nasa.gov/mission/apollo-11/")).toBe("nasa.gov/mission/apollo-11");
    expect(monogram("NASA")).toBe("N");
    expect(monogram("World Health Organization")).toBe("WH");
    expect(monogram("Copernicus Climate Change Service")).toBe("CC");
  });
});

describe("source filters", () => {
  it("filters by publisher and by source status", () => {
    expect(new Set(svc.query({ publisher: "nasa" }).map((s) => s.id))).toEqual(new Set(["webb-launch", "webb-first-images", "apollo-11", "crew-dragon-demo2"]));
    const audited = Object.keys(SOURCE_AUDIT).length;
    expect(svc.query({ verification: "verified" })).toHaveLength(audited);
    expect(svc.query({ verification: "needs-verification" })).toHaveLength(70 - audited);
    expect(svc.query({ publisher: "Al Jazeera" }).length).toBeGreaterThan(0);
  });
});

describe("source audit report", () => {
  it("is up to date with the data (npm run sources:report)", async () => {
    const { readFileSync } = await import("node:fs");
    const { buildSourceAuditReport } = await import("./data/sourceAuditReport");
    const file = readFileSync(new URL("../../docs/SOURCE_AUDIT_REPORT.md", import.meta.url), "utf8");
    expect(file).toBe(buildSourceAuditReport());
  });
});
