// Build-time helper: searches Wikimedia Commons for freely licensed news photography and writes a
// review page. Reads METADATA ONLY — no image files are saved. Thumbnails on the review page are
// loaded from Wikimedia when the page is viewed.
//   Output: tmp/news-candidates.json, tmp/news-review.html
import { writeFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UA = "WorldPulseDev/0.1 (open-source asset curation script)";
const PER_QUERY = 6;

// [category, search query]
const QUERIES = [
  ["Politics", "G20 summit leaders family photo"],
  ["Politics", "United Nations General Assembly hall session"],
  ["Politics", "European Parliament plenary session Strasbourg"],
  ["Politics", "election polling station voters"],
  ["International Relations", "NATO summit leaders"],
  ["International Relations", "Security Council meeting United Nations"],
  ["Conflicts & Security", "Ukraine war destroyed building"],
  ["Conflicts & Security", "UN peacekeepers patrol"],
  ["Conflicts & Security", "refugees camp aid distribution"],
  ["Business & Economics", "New York Stock Exchange trading floor"],
  ["Business & Economics", "container ship port cranes"],
  ["Business & Economics", "Bombay Stock Exchange building"],
  ["Technology & AI", "data center server racks"],
  ["Technology & AI", "semiconductor wafer cleanroom"],
  ["Technology & AI", "humanoid robot exhibition"],
  ["Science & Space", "Falcon 9 launch night"],
  ["Science & Space", "International Space Station Earth"],
  ["Science & Space", "James Webb Space Telescope mirror"],
  ["Science & Space", "CERN Large Hadron Collider tunnel"],
  ["Science & Space", "ISRO launch PSLV"],
  ["Health", "COVID-19 vaccination clinic"],
  ["Health", "hospital intensive care unit nurses"],
  ["Environment & Climate", "wildfire forest fire night"],
  ["Environment & Climate", "flood aerial view town"],
  ["Environment & Climate", "hurricane satellite image"],
  ["Environment & Climate", "climate strike protest march"],
  ["Environment & Climate", "glacier calving ice"],
  ["Sports", "FIFA World Cup final stadium"],
  ["Sports", "Olympic Games opening ceremony stadium"],
  ["Sports", "cricket world cup match stadium"],
  ["Entertainment & Culture", "Cannes film festival red carpet"],
  ["Entertainment & Culture", "Kumbh Mela crowd"],
  ["Entertainment & Culture", "music festival crowd stage"],
  ["Education", "university graduation ceremony"],
  ["Education", "students classroom school Africa"],
  ["Society", "protest march crowd city"],
  ["Society", "earthquake rescue workers rubble"],
  ["History", "Fall of the Berlin Wall 1989"],
  ["History", "Apollo 11 Aldrin Moon"],
  ["History", "Nelson Mandela 1990"],
];

const ALLOWED = /^(public domain|pd|cc0|cc by(-sa)? [0-9.]+|cc by(-sa)?$)/i;
const strip = (s = "") => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function search(q) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  Object.entries({
    action: "query", format: "json", generator: "search", gsrnamespace: "6",
    gsrsearch: `${q} filetype:bitmap`, gsrlimit: "30", prop: "imageinfo",
    iiprop: "url|size|extmetadata", iiurlwidth: "480",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|DateTimeOriginal",
  }).forEach(([k, v]) => url.searchParams.set(k, v));
  let res;
  for (let attempt = 0; attempt < 6; attempt++) {
    res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status !== 429) break;
    const wait = (Number(res.headers.get("retry-after")) || 10 * (attempt + 1)) * 1000;
    console.log(`  429 — waiting ${wait / 1000}s`);
    await new Promise((r) => setTimeout(r, wait));
  }
  if (!res.ok) throw new Error(`${res.status} for ${q}`);
  const json = await res.json();
  const pages = Object.values(json.query?.pages ?? {}).sort((a, b) => a.index - b.index);
  return pages.map((p) => {
    const ii = p.imageinfo?.[0] ?? {};
    const m = ii.extmetadata ?? {};
    return {
      title: p.title.replace(/^File:/, ""),
      page: ii.descriptionurl, original: ii.url?.split("?")[0], thumb: ii.thumburl,
      width: ii.width, height: ii.height,
      license: strip(m.LicenseShortName?.value), licenseUrl: m.LicenseUrl?.value ?? "",
      artist: strip(m.Artist?.value).slice(0, 120), credit: strip(m.Credit?.value).slice(0, 160),
      description: strip(m.ImageDescription?.value).slice(0, 220), date: strip(m.DateTimeOriginal?.value).slice(0, 20),
    };
  }).filter((c) => c.license && ALLOWED.test(c.license) && !/nc|nd/i.test(c.license.replace(/^cc /i, ""))
    && c.width >= 1600 && c.width > c.height * 1.2);
}

async function main() {
  const out = [];
  const seen = new Set();
  let cache = [];
  try { cache = JSON.parse(await readFile(path.join(ROOT, "tmp/news-candidates.json"), "utf8")); } catch {}
  for (const [category, q] of QUERIES) {
    const cached = cache.find((g) => g.query === q && g.candidates.length);
    if (cached) { cached.candidates.forEach((c) => seen.add(c.title)); out.push(cached); continue; }
    try {
      const hits = (await search(q)).filter((c) => !seen.has(c.title)).slice(0, PER_QUERY);
      hits.forEach((c) => seen.add(c.title));
      out.push({ category, query: q, candidates: hits });
      console.log(`${hits.length}  ${category} — ${q}`);
    } catch (e) {
      console.log(`ERR ${q}: ${e.message}`);
      out.push({ category, query: q, candidates: [] });
    }
    await new Promise((r) => setTimeout(r, 2000)); // be polite to the API
  }
  await mkdir(path.join(ROOT, "tmp"), { recursive: true });
  await writeFile(path.join(ROOT, "tmp/news-candidates.json"), JSON.stringify(out, null, 2));

  const esc = (s = "") => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  let id = 0;
  const sections = out.map((g) => `<h2>${esc(g.category)} <small>${esc(g.query)}</small></h2><div class="grid">` +
    g.candidates.map((c) => `<figure id="c${++id}"><img loading="lazy" src="${esc(c.thumb)}" alt=""><figcaption><b>#${id}</b> ${esc(c.title)}<br><span>${esc(c.license)} · ${esc(c.artist)} · ${c.width}×${c.height}</span><br><a href="${esc(c.page)}" target="_blank">source</a></figcaption></figure>`).join("") +
    `</div>`).join("");
  await writeFile(path.join(ROOT, "tmp/news-review.html"), `<!doctype html><meta charset="utf-8"><title>News image candidates</title>
<style>body{background:#111;color:#ddd;font:13px system-ui;margin:16px}h2{font-size:15px;margin:24px 0 8px;color:#e7e7db}small{color:#888;font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}figure{margin:0;background:#1b1b1b;padding:6px}
img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block}figcaption{padding:4px 2px;line-height:1.35;word-break:break-word}span{color:#999}a{color:#8ab}</style>
<h1 style="font-size:18px">WORLD PULSE — news image candidates (metadata only, thumbnails served by Wikimedia)</h1>${sections}`);
  console.log(`total candidates: ${id}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
