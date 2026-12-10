// Build-time only: traces the supplied PULSE logo raster into a faithful vector (SVG).
// The artwork is NOT redrawn — potrace fits curves to the exact white shapes of the original.
// Outputs:
//   public/assets/logo/pulse-logo.svg          (white artwork, transparent background, cropped to artwork)
//   assets-source/logo/trace-report.json       (fidelity metrics vs. the original)
//   tmp/logo-compare.png                       (original | trace | difference, for review)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import potrace from "potrace";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "assets-source/logo/pulse-logo-original.webp");
const OUT_SVG = path.join(ROOT, "public/assets/logo/pulse-logo.svg");
const REPORT = path.join(ROOT, "assets-source/logo/trace-report.json");
const COMPARE = path.join(ROOT, "tmp/logo-compare.png");

const UPSCALE = 4; // trace at 4x so curve fitting follows the anti-aliased edge precisely
const THRESHOLD = 128;
const BLUR = 3.5; // px at 4x: removes webp compression ripple so curves fit cleanly

const trace = (buf, opts) =>
  new Promise((resolve, reject) => potrace.trace(buf, opts, (err, svg) => (err ? reject(err) : resolve(svg))));

async function main() {
  const meta = await sharp(SRC).metadata();
  const W = meta.width, H = meta.height;

  // 1. Upscale (smooth) then trace. Grayscale, white artwork on black.
  const up = await sharp(SRC).greyscale().resize(W * UPSCALE, H * UPSCALE, { kernel: "lanczos3" }).blur(BLUR).png().toBuffer();
  let svg = await trace(up, {
    threshold: THRESHOLD,
    blackOnWhite: false, // trace the light (white) shapes
    color: "#FFFFFF",
    background: "transparent",
    turdSize: 8 * UPSCALE, // drop specks smaller than ~8 px at original scale
    alphaMax: 1.334, // near 4/3 = favour smooth curves over corners (artwork is all fluid curves)
    optCurve: true,
    optTolerance: 0.8,
  });

  // 2. Crop the viewBox to the artwork bounds (keeps coordinates in the 4x space).
  const mask = await sharp(SRC).greyscale().threshold(THRESHOLD).raw().toBuffer();
  let minX = W, minY = H, maxX = 0, maxY = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (mask[y * W + x] > 0) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  const pad = 4;
  const vb = [(minX - pad) * UPSCALE, (minY - pad) * UPSCALE, (maxX - minX + 1 + 2 * pad) * UPSCALE, (maxY - minY + 1 + 2 * pad) * UPSCALE];
  const pathMatch = svg.match(/<path[^>]*d="([^"]+)"[^>]*\/>/);
  if (!pathMatch) throw new Error("No path in traced SVG");
  const d = pathMatch[1];
  svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(" ")}" width="${vb[2] / UPSCALE}" height="${vb[3] / UPSCALE}">` +
    `<!-- PULSE logo: faithful potrace vector of assets-source/logo/pulse-logo-original.webp. Do not edit by hand. -->` +
    `<path fill="#FFFFFF" fill-rule="evenodd" d="${d}"/></svg>`;
  await mkdir(path.dirname(OUT_SVG), { recursive: true });
  await writeFile(OUT_SVG, svg);

  // 3. Fidelity check: rasterise trace at original size and compare masks.
  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W * UPSCALE} ${H * UPSCALE}" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><path fill="#FFF" fill-rule="evenodd" d="${d}"/></svg>`;
  const traced = await sharp(Buffer.from(fullSvg)).greyscale().threshold(THRESHOLD).raw().toBuffer();
  let inter = 0, uni = 0, onlyOrig = 0, onlyTrace = 0;
  const diff = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const a = mask[i] > 0, b = traced[i] > 0;
    if (a && b) inter++;
    if (a || b) uni++;
    if (a && !b) { onlyOrig++; diff[i * 3] = 255; }            // red: in original, missing from trace
    else if (b && !a) { onlyTrace++; diff[i * 3 + 2] = 255; }  // blue: in trace, not in original
    else if (a && b) { diff[i * 3] = diff[i * 3 + 1] = diff[i * 3 + 2] = 90; }
  }
  const report = {
    source: "assets-source/logo/pulse-logo-original.webp",
    sourceSize: [W, H],
    artworkBounds: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
    iou: +(inter / uni).toFixed(5),
    pixelsOnlyInOriginal: onlyOrig,
    pixelsOnlyInTrace: onlyTrace,
    artworkPixels: inter + onlyOrig,
    pathBytes: d.length,
  };
  await writeFile(REPORT, JSON.stringify(report, null, 2));

  // 4. Comparison image: original | trace | diff
  await mkdir(path.dirname(COMPARE), { recursive: true });
  const crop = { left: Math.max(0, minX - 20), top: Math.max(0, minY - 20), width: Math.min(W, maxX - minX + 41), height: Math.min(H, maxY - minY + 41) };
  const origC = await sharp(SRC).extract(crop).png().toBuffer();
  const traceC = await sharp(Buffer.from(fullSvg)).extract(crop).png().toBuffer();
  const diffC = await sharp(diff, { raw: { width: W, height: H, channels: 3 } }).extract(crop).png().toBuffer();
  const cw = crop.width, ch = crop.height, gap = 16;
  await sharp({ create: { width: cw * 3 + gap * 2, height: ch, channels: 3, background: "#222" } })
    .composite([{ input: origC, left: 0, top: 0 }, { input: traceC, left: cw + gap, top: 0 }, { input: diffC, left: 2 * (cw + gap), top: 0 }])
    .png().toFile(COMPARE);

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
