import type { SourceLink, Story } from "../types";
import { DEMO_STORIES, RAW_SOURCES } from "./demoStories.ts";
import { PUBLISHERS } from "./publishers.ts";
import { SOURCE_AUDIT } from "./sourceAudit.ts";

/**
 * docs/SOURCE_AUDIT_REPORT.md, built from the data itself (npm run sources:report), so its counts
 * cannot drift from what the site shows. A unit test fails if the file is out of date.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fmt = (v: string) => {
  const [y, m, d] = v.split("-");
  return d ? `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}` : m ? `${MONTHS[Number(m) - 1]} ${y}` : y;
};
const isWiki = (url: string) => /^https?:\/\/([a-z0-9-]+\.)*wikipedia\.org(\/|$)/i.test(url);
const background = (l: SourceLink) => isWiki(l.url) || l.kind === "reference" || l.role === "background";
const verified = (l: SourceLink) => l.verification === "verified" && !!l.checked;
const originals = (s: Story) => s.sources.filter((l) => !background(l));
const TYPE: Record<string, string> = {
  "news-report": "news report",
  "official-page": "official page",
  "official-document": "official document",
  "press-release": "press release",
  statement: "statement",
  "research-paper": "research paper",
  "court-ruling": "court ruling",
  data: "data",
};
const cell = (s: string) => s.replace(/\|/g, "\\|");

export function buildSourceAuditReport(): string {
  const stories = DEMO_STORIES;
  const audited = stories.filter((s) => SOURCE_AUDIT[s.id]);
  const status = (s: Story) => {
    const o = originals(s);
    const v = o.filter(verified).length;
    return v === 0 ? "needs verification" : v === o.length ? "verified" : "partly verified";
  };
  const read = audited.flatMap((s) => originals(s).filter(verified));
  const byMethod = (m: string) => read.filter((l) => l.checked!.method === m).length;
  const publishers = new Set(read.map((l) => l.publisher));
  const typeOf = new Map(PUBLISHERS.map((p) => [p.name, p.type]));
  const news = new Set(read.filter((l) => l.kind === "publisher").map((l) => l.publisher));
  const raw = new Map(RAW_SOURCES);
  const moved = audited.flatMap((s) => (SOURCE_AUDIT[s.id].background ?? []).map((u) => [s.id, u] as const));
  const wikiOnlyBefore = audited.filter((s) => raw.get(s.id)!.every((l) => isWiki(l.url))).length;
  const batches = [...new Set(audited.map((s) => SOURCE_AUDIT[s.id].batch))].sort();
  const noPlace = stories.filter((s) => (s.places ?? []).length === 0);

  const lines: string[] = [];
  const p = (...l: string[]) => lines.push(...l);
  p(
    "# Source audit report",
    "",
    "_Generated from `lib/pulse/data/sourceAudit.ts` and the demo stories by `npm run sources:report`. Do not edit by hand: a unit test fails if this file is out of date._",
    "",
    `**Progress:** ${audited.length} of ${stories.length} stories audited (batch${batches.length === 1 ? "" : "es"} ${batches.join(", ")} of 7). The other ${stories.length - audited.length} have not been audited yet and show "Source verification needed".`,
    "",
    "## How a source is checked",
    "- Every link listed as an original source was **opened and read** on the date shown, and supports the story's summary (its dates, numbers and names).",
    "- Headline, date and author are copied **exactly as printed** on the page. An author is recorded only when the page names a person.",
    "- `http`: fetched and parsed by `scripts/check-sources.mjs`, which can re-check it (`npm run sources:check`). `browser`: read in a browser because the page needs scripts or blocks automated requests.",
    "- A page that could not be read (blocked, security check, error) is **not used**. It is listed under \"Tried and not used\".",
    "- Wikipedia stays as **background reading** only and is never counted as an original source.",
    "- No URL, headline, author or date was typed from memory.",
    "",
    "## Totals",
    "| Measure | Count |",
    "|---|---|",
    `| Stories audited | ${audited.length} |`,
    `| Stories fully verified | ${stories.filter((s) => status(s) === "verified").length} |`,
    `| Stories partly verified | ${stories.filter((s) => status(s) === "partly verified").length} |`,
    `| Stories still needing verification | ${stories.filter((s) => status(s) === "needs verification").length} |`,
    `| Original sources read and verified | ${read.length} (${byMethod("http")} by http, ${byMethod("browser")} in a browser) |`,
    `| Audited stories with more than one original source | ${audited.filter((s) => originals(s).filter(verified).length > 1).length} |`,
    `| Audited stories with a primary (official or organiser's) source | ${audited.filter((s) => originals(s).some((l) => verified(l) && l.role === "primary")).length} |`,
    `| Audited stories with an independent news report | ${audited.filter((s) => originals(s).some((l) => verified(l) && l.role === "secondary")).length} |`,
    `| Audited stories that had only Wikipedia before | ${wikiOnlyBefore} |`,
    `| Stories where Wikipedia remains, as background only | ${stories.filter((s) => s.sources.some((l) => isWiki(l.url))).length} |`,
    `| Earlier official links moved to background (general pages, not reports of the event) | ${moved.length} |`,
    `| Different publishers among verified sources | ${publishers.size} (${news.size} news organisations) |`,
    `| Category corrections made during the audit | 0 (categories were reviewed in Stage 1) |`,
    `| Stories with no place below country level | ${noPlace.length} |`,
    `| Stories with no country | ${stories.filter((s) => s.countries.length === 0).length} |`,
    "",
    "## Audited stories",
    "| Story | Event date | Original sources (as printed) | Status |",
    "|---|---|---|---|",
  );
  for (const s of audited) {
    const src = originals(s)
      .map((l) => {
        const role = l.role === "secondary" ? "independent report" : "primary";
        const meta = [TYPE[l.sourceType ?? ""] ?? "source", l.published && fmt(l.published.value), l.author && `by ${l.author}`].filter(Boolean).join(", ");
        return `**${cell(l.publisher)}** (${role}; ${meta}): [${cell(l.headline ?? l.url)}](${l.url}) _read ${l.checked?.on ?? "—"}, ${l.checked?.method ?? "not checked"}_`;
      })
      .join("<br>");
    p(`| ${cell(s.headline)} (\`${s.id}\`) | ${fmt(s.date.value)}${s.endDate ? ` – ${fmt(s.endDate.value)}` : ""} | ${src} | ${status(s)} |`);
  }
  if (moved.length) {
    p("", "## Moved to background reading", "| Story | Link | Why |", "|---|---|---|");
    for (const [id, u] of moved) p(`| \`${id}\` | ${u} | A general page about the subject; it does not report this event. Kept as background, not deleted |`);
  }
  const notes = audited.flatMap((s) => (SOURCE_AUDIT[s.id].notes ?? []).map((n) => [s.id, n] as const));
  if (notes.length) {
    p("", "## Tried and not used, and other notes", "| Story | Note |", "|---|---|");
    for (const [id, n] of notes) p(`| \`${id}\` | ${cell(n)} |`);
  }
  p("", "## Publishers of verified sources", "| Publisher | Type | Verified sources |", "|---|---|---|");
  for (const name of [...publishers].sort((a, b) => a.localeCompare(b))) p(`| ${name} | ${typeOf.get(name) ?? "—"} | ${read.filter((l) => l.publisher === name).length} |`);
  p("", "## Not audited yet", stories.filter((s) => !SOURCE_AUDIT[s.id]).map((s) => `\`${s.id}\``).join(", ") || "None.", "");
  return lines.join("\n");
}
