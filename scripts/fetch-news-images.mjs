// Build-time only: downloads the user-approved news photos listed in data/news-images.source.json
// (Wikimedia Commons, free licenses) at a reduced size, then writes web-ready WebP textures:
//   public/assets/news/<id>-lg.webp   960×640  (desktop)
//   public/assets/news/<id>-sm.webp   480×320  (mobile / low tier)
// plus lib/assets/newsImages.json (manifest used by the app) and ASSET_CREDITS.md.
// Raw downloads go to tmp/news-raw/ (gitignored). Re-running skips files already downloaded.
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "data/news-images.source.json");
const RAW = path.join(ROOT, "tmp/news-raw");
const OUT = path.join(ROOT, "public/assets/news");
const MANIFEST = path.join(ROOT, "lib/assets/newsImages.json");
const CREDITS = path.join(ROOT, "ASSET_CREDITS.md");
const UA = "WorldPulseDev/0.1 (open-source asset curation script)";
const FETCH_WIDTH = 1280;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => access(p).then(() => true, () => false);

async function getJson(url) {
  for (let a = 0; a < 6; a++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.status === 429) { await sleep((Number(r.headers.get("retry-after")) || 15) * 1000); continue; }
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
  throw new Error(`rate limited: ${url}`);
}
async function getBytes(url) {
  for (let a = 0; a < 6; a++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.status === 429) { await sleep((Number(r.headers.get("retry-after")) || 15) * 1000); continue; }
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    const type = r.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) throw new Error(`not an image (${type}): ${url}`);
    return Buffer.from(await r.arrayBuffer());
  }
  throw new Error(`rate limited: ${url}`);
}

async function main() {
  const items = JSON.parse(await readFile(SRC, "utf8"));
  await mkdir(RAW, { recursive: true });
  await mkdir(OUT, { recursive: true });
  await mkdir(path.dirname(MANIFEST), { recursive: true });

  // Resolve sized thumbnail URLs from the API (batches of 25 titles).
  const thumbs = new Map();
  for (let i = 0; i < items.length; i += 25) {
    const batch = items.slice(i, i + 25);
    const u = new URL("https://commons.wikimedia.org/w/api.php");
    Object.entries({ action: "query", format: "json", prop: "imageinfo", iiprop: "url", iiurlwidth: String(FETCH_WIDTH),
      titles: batch.map((b) => "File:" + b.title).join("|") }).forEach(([k, v]) => u.searchParams.set(k, v));
    const j = await getJson(u);
    const norm = new Map((j.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of Object.values(j.query.pages)) {
      const t = (norm.get(p.title) ?? p.title).replace(/^File:/, "");
      thumbs.set(t, p.imageinfo?.[0]?.thumburl?.split("?")[0]);
    }
    await sleep(1500);
  }

  const manifest = [];
  for (const it of items) {
    const raw = path.join(RAW, it.id + ".img");
    if (!(await exists(raw))) {
      const url = thumbs.get(it.title);
      if (!url) throw new Error(`no thumbnail for ${it.title}`);
      await writeFile(raw, await getBytes(url));
      process.stdout.write(`downloaded ${it.id}\n`);
      await sleep(1200);
    }
    const base = sharp(raw, { failOn: "error" }).rotate();
    const meta = await base.metadata();
    const lg = `${it.id}-lg.webp`, sm = `${it.id}-sm.webp`;
    await base.clone().resize(960, 640, { fit: "cover", position: "attention" }).webp({ quality: 74 }).toFile(path.join(OUT, lg));
    await base.clone().resize(480, 320, { fit: "cover", position: "attention" }).webp({ quality: 70 }).toFile(path.join(OUT, sm));
    manifest.push({
      id: it.id, category: it.category, title: it.title.replace(/\.(jpe?g|png|webp)$/i, ""),
      src: `/assets/news/${lg}`, srcSmall: `/assets/news/${sm}`,
      license: it.license, licenseUrl: it.licenseUrl, author: it.artist || it.credit || "Unknown",
      sourcePage: it.sourcePage, date: it.date, fetchedFrom: [meta.width, meta.height],
    });
  }
  await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");

  const md = ["# Asset Credits", "",
    "## PULSE logo", "Original artwork supplied by the project owner. `public/assets/logo/` contains a faithful vector trace and derived SDF textures.", "",
    "## News photography (spiral gallery)",
    "All images are from [Wikimedia Commons](https://commons.wikimedia.org/) under the licenses shown. Images were resized and cropped to 3:2 for use as gallery textures; no other changes were made.", "",
    "| # | Category | Title | Author | License | Source |", "|---|---|---|---|---|---|",
    ...manifest.map((m, i) => `| ${i + 1} | ${m.category} | ${m.title.replace(/\|/g, "/")} | ${m.author.replace(/\|/g, "/")} | ${m.licenseUrl ? `[${m.license}](${m.licenseUrl})` : m.license} | [Commons](${m.sourcePage}) |`),
    ""];
  await writeFile(CREDITS, md.join("\n"));
  console.log(`done: ${manifest.length} images`);
}

main().catch((e) => { console.error(e); process.exit(1); });
