#!/usr/bin/env node
/**
 * Source checking for the audit (₹0: plain HTTP from this machine, one request per URL).
 *
 *   node scripts/check-sources.mjs --inspect <url> [--terms "5%|2035|defence"]
 *       Prints what the page itself says: HTTP status, final address, headline (title, og:title,
 *       JSON-LD), publication date, author and site name, and whether each term appears in the
 *       page text. Used while auditing; it changes nothing.
 *
 *   node scripts/check-sources.mjs            (npm run sources:check)
 *       Re-checks every recorded source checked by "http" and reports any that no longer answer
 *       200 or whose recorded headline is no longer on the page. It never marks anything verified
 *       and never edits data: a person reviews the report.
 */
import { readFileSync } from "node:fs";

const UA = "Mozilla/5.0 (compatible; WorldPulseSourceCheck/1.0; manual audit)";

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const fold = (s) => decode(s).normalize("NFKD").replace(/\p{M}/gu, "").replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').toLowerCase();

function meta(html, key) {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "") || undefined : undefined;
}

function jsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v) => {
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v === "object") {
          if (v.headline || v.datePublished) out.push(v);
          if (v["@graph"]) walk(v["@graph"]);
        }
      };
      walk(JSON.parse(m[1]));
    } catch {
      /* not JSON */
    }
  }
  return out;
}

const names = (a) => (Array.isArray(a) ? a : a ? [a] : []).map((x) => (typeof x === "string" ? x : x?.name)).filter(Boolean);

export async function inspect(url, terms = []) {
  let res;
  try {
    res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" }, redirect: "follow", signal: AbortSignal.timeout(20000) });
  } catch (e) {
    return { url, status: 0, error: String(e.cause?.code ?? e.message) };
  }
  const html = res.headers.get("content-type")?.includes("html") ? await res.text() : "";
  const ld = jsonLd(html);
  const text = fold(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "));
  return {
    url,
    status: res.status,
    finalUrl: res.url !== url ? res.url : undefined,
    title: decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || undefined,
    ogTitle: meta(html, "og:title"),
    h1: decode((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "").replace(/<[^>]+>/g, " ")) || undefined,
    // Every <h1>: some pages put a cookie or privacy banner's heading first.
    h1s: [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, " ")).trim()).filter(Boolean),
    ldHeadline: ld.find((x) => x.headline)?.headline,
    site: meta(html, "og:site_name"),
    published: meta(html, "article:published_time") ?? ld.find((x) => x.datePublished)?.datePublished ?? meta(html, "date") ?? meta(html, "dc.date") ?? meta(html, "datePublished"),
    modified: meta(html, "article:modified_time") ?? ld.find((x) => x.dateModified)?.dateModified,
    author: meta(html, "author") ?? (names(ld.find((x) => x.author)?.author).join(", ") || undefined),
    terms: Object.fromEntries(terms.map((t) => [t, text.includes(fold(t))])),
  };
}

async function checkAll() {
  const seed = JSON.parse(readFileSync(new URL("../backend/app/seed/curated.json", import.meta.url), "utf8"));
  const links = seed.stories.flatMap((s) => s.sources.filter((l) => l.verification === "verified" && l.checked?.method === "http").map((l) => ({ story: s.id, ...l })));
  const problems = [];
  for (const l of links) {
    const r = await inspect(l.url);
    const page = fold([r.title, r.ogTitle, ...(r.h1s ?? []), r.ldHeadline].filter(Boolean).join(" | "));
    const ok = r.status === 200 && (!l.headline || page.includes(fold(l.headline)));
    console.log(`${ok ? "ok  " : "FAIL"} ${l.story}  ${l.publisher}  ${r.status}  ${l.url}`);
    if (!ok) problems.push({ ...l, status: r.status, pageTitle: r.ogTitle ?? r.title });
    await new Promise((d) => setTimeout(d, 1000));
  }
  console.log(`\nRe-checked ${links.length} sources first checked by http; ${problems.length} need a person to look.`);
  if (problems.length) console.log(JSON.stringify(problems, null, 2));
  console.log("Sources checked in a browser are not re-checked here.");
}

const args = process.argv.slice(2);
const i = args.indexOf("--inspect");
if (i >= 0) {
  const t = args.indexOf("--terms");
  const terms = t >= 0 ? args[t + 1].split("|") : [];
  for (const url of args.slice(i + 1).filter((a, k, all) => !a.startsWith("--") && all[k - 1] !== "--terms")) console.log(JSON.stringify(await inspect(url, terms), null, 2));
} else {
  await checkAll();
}
