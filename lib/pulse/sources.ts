import { formatFuzzy } from "./dates";
import type { PublisherType, SourceLink, SourceRole, SourceStatus, SourceType, Story } from "./types";

/**
 * Source rules shared by the story page, filters and tests.
 * - Wikipedia (and any `reference` link) is background reading, never an original source.
 * - A link is verified only when a real check recorded it; missing means unverified.
 */

const host = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
};

export const isWikipedia = (url: string) => /(^|\.)wikipedia\.org$/.test(host(url));

export function roleOf(link: SourceLink): SourceRole {
  if (isWikipedia(link.url) || link.kind === "reference") return "background";
  return link.role === "background" ? "background" : (link.role ?? "primary");
}

export const isVerified = (link: SourceLink) => link.verification === "verified" && !!link.checked;

/** Original sources (primary first, then independent reports), in their stored order. */
export function originalSources(story: Pick<Story, "sources">): SourceLink[] {
  const list = story.sources.filter((l) => roleOf(l) !== "background");
  return [...list.filter((l) => roleOf(l) === "primary"), ...list.filter((l) => roleOf(l) === "secondary")];
}

export const backgroundSources = (story: Pick<Story, "sources">) => story.sources.filter((l) => roleOf(l) === "background");

export function sourceStatus(story: Pick<Story, "sources">): SourceStatus {
  const originals = originalSources(story);
  const verified = originals.filter(isVerified).length;
  if (verified === 0) return "needs-verification";
  return verified === originals.length ? "verified" : "partly-verified";
}

/** Where the story comes from: the original article or document, and the publisher's own website. */
export function originalLink(story: Pick<Story, "sources">): { publisher: string; url: string; site: string; host: string } | null {
  const link = originalSources(story)[0];
  if (!link) return null;
  try {
    const u = new URL(link.url);
    return { publisher: link.publisher, url: link.url, site: u.origin, host: u.hostname.replace(/^www\./, "") };
  } catch {
    return null;
  }
}

export const SOURCE_STATUS_LABEL: Record<SourceStatus, string> = {
  verified: "Sources verified",
  "partly-verified": "Partly verified",
  "needs-verification": "Source verification needed",
};

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  "news-report": "News report",
  "official-page": "Official page",
  "official-document": "Official document",
  "press-release": "Press release",
  statement: "Statement",
  "research-paper": "Research paper",
  "court-ruling": "Court ruling",
  data: "Data",
  reference: "Reference",
};

export const PUBLISHER_TYPE_LABEL: Record<PublisherType, string> = {
  "news-agency": "News agency",
  newspaper: "Newspaper",
  broadcaster: "Broadcaster",
  magazine: "Magazine",
  "digital-news": "Digital news",
  "public-body": "Public body",
  intergovernmental: "International organisation",
  research: "Research organisation",
  journal: "Journal",
  university: "University",
  company: "Company",
  "sports-body": "Sports body",
  reference: "Reference work",
  other: "Publisher",
};

/** What the link is, from the page if recorded, else from how it was filed. */
export function typeLabel(link: SourceLink): string {
  if (link.sourceType) return SOURCE_TYPE_LABEL[link.sourceType];
  return link.kind === "official" ? "Official page" : link.kind === "reference" ? "Reference" : "Publisher's page";
}

export function readLabel(link: SourceLink): string {
  switch (link.sourceType) {
    case "news-report":
      return "Read original report";
    case "official-document":
    case "press-release":
    case "statement":
    case "court-ruling":
      return "Read original document";
    case "research-paper":
      return "Read the paper";
    case "data":
      return "See the data";
    default:
      return link.kind === "official" ? "Open official page" : "Open original source";
  }
}

/** "Official document · 25 June 2025", with the author when the page names one. */
export function sourceMeta(link: SourceLink): string {
  return [typeLabel(link), link.published && formatFuzzy(link.published, true), link.author && `By ${link.author}`].filter(Boolean).join(" · ");
}

/** The address without scheme or "www.", for links whose headline hasn't been read yet. */
export function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + decodeURI(u.pathname)).replace(/\/$/, "");
  } catch {
    return url;
  }
}

/** One or two letters: "NASA" → "N", "World Health Organization" → "WH". */
export function monogram(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[\p{Lu}\d]/u.test(w));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (name.trim()[0] ?? "?").toUpperCase();
}
