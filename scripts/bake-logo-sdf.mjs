// Build-time only: bakes signed-distance-field (SDF) textures from the approved logo vector
// (public/assets/logo/pulse-logo.svg). The shader thresholds the SDF so edges stay crisp at
// any zoom, and widening the threshold gives a natural depth-of-field blur.
//
// Two textures:
//   pulse-sdf.png      whole logo, used at normal distances
//   pulse-sdf-gap.png  high-detail tile around the L–S gap, used as the camera dives in
// Encoding: 8-bit RGB. R = precise distance (small spread), G = long-range distance (wide spread)
// for large depth blur. Each: 128 = edge, >128 inside artwork, value = 128 + d/spread*127 (d in texels).
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SVG = path.join(ROOT, "public/assets/logo/pulse-logo.svg");
const OUT_DIR = path.join(ROOT, "public/assets/logo");
const META = path.join(ROOT, "lib/intro/logoMeta.json");

// L–S gap centre, measured on the original 1672×941 artwork (see docs/intro-architecture.md).
const GAP_PX = { x: 940, y: 425 };
// Globe circle fitted to the outer edge of the artwork (original px). Its black interior is the
// artwork's own background; the shader fills it so objects behind the logo do not show through.
const GLOBE_PX = { x: 829.2, y: 454.9, r: 327.4 };
// Detail tile: box around the gap in original pixels.
const TILE_PX = { x: 850, y: 335, w: 180, h: 180 };

const SUPERSAMPLE = 4;

// --- exact Euclidean distance transform (Felzenszwalb & Huttenlocher) ---
const INF = 1e20;
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
function edt(grid, w, h) {
  const n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(d[x]);
  }
  return grid;
}

async function bake({ svg, vb, region, outW, outH, spread, spreadWide, file }) {
  // region: [x, y, w, h] in viewBox units
  const W = outW * SUPERSAMPLE, H = outH * SUPERSAMPLE;
  const d = svg.match(/ d="([^"]+)"/)[1];
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${region.join(" ")}" width="${W}" height="${H}" preserveAspectRatio="none"><rect x="${region[0]}" y="${region[1]}" width="${region[2]}" height="${region[3]}" fill="#000"/><path fill="#FFF" fill-rule="evenodd" d="${d}"/></svg>`;
  const { data: raw, info } = await sharp(Buffer.from(doc), { limitInputPixels: false })
    .flatten({ background: "#000" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 1) throw new Error(`expected 1 channel, got ${info.channels}`);
  const N = W * H;
  const outside = new Float32Array(N), inside = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const on = raw[i] >= 128;
    outside[i] = on ? 0 : INF;
    inside[i] = on ? INF : 0;
  }
  edt(outside, W, H); // distance to nearest "on" pixel, for off pixels
  edt(inside, W, H);  // distance to nearest "off" pixel, for on pixels
  const out = Buffer.alloc(outW * outH * 3);
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    let sum = 0;
    for (let sy = 0; sy < SUPERSAMPLE; sy++) for (let sx = 0; sx < SUPERSAMPLE; sx++) {
      const i = (y * SUPERSAMPLE + sy) * W + (x * SUPERSAMPLE + sx);
      // signed distance in supersampled pixels, +inside; -0.5 offsets put the edge between pixels
      sum += inside[i] > 0 ? inside[i] - 0.5 : -(outside[i] - 0.5);
    }
    const dTex = sum / (SUPERSAMPLE * SUPERSAMPLE) / SUPERSAMPLE; // in output texels
    const enc = (sp) => Math.max(0, Math.min(255, Math.round(128 + (dTex / sp) * 127)));
    const o = (y * outW + x) * 3;
    out[o] = enc(spread);
    out[o + 1] = enc(spreadWide);
  }
  await sharp(out, { raw: { width: outW, height: outH, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_DIR, file));
  return { file, width: outW, height: outH, spread, spreadWide };
}

async function main() {
  const svg = await readFile(SVG, "utf8");
  const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number); // in 4x trace units
  const U = 4; // trace units per original pixel
  const [vx, vy, vw, vh] = vb;
  const toUv = (px, py) => ({ u: (px * U - vx) / vw, v: (py * U - vy) / vh }); // v measured from top

  const full = await bake({ svg, vb, region: vb, outW: 2048, outH: Math.round(2048 * vh / vw), spread: 24, spreadWide: 96, file: "pulse-sdf.png" });
  const tileRegion = [TILE_PX.x * U, TILE_PX.y * U, TILE_PX.w * U, TILE_PX.h * U];
  const tile = await bake({ svg, vb, region: tileRegion, outW: 1024, outH: 1024, spread: 48, spreadWide: 192, file: "pulse-sdf-gap.png" });

  const t0 = toUv(TILE_PX.x, TILE_PX.y), t1 = toUv(TILE_PX.x + TILE_PX.w, TILE_PX.y + TILE_PX.h);
  const meta = {
    note: "Generated by scripts/bake-logo-sdf.mjs — do not edit by hand. UVs: u left→right, v top→bottom, over the logo SVG viewBox.",
    aspect: vw / vh,
    full,
    gapTile: { ...tile, uvRect: [t0.u, t0.v, t1.u, t1.v] },
    gapTarget: { ...toUv(GAP_PX.x, GAP_PX.y), sourcePx: GAP_PX },
    globe: { ...toUv(GLOBE_PX.x, GLOBE_PX.y), r: (GLOBE_PX.r * U) / vw, sourcePx: GLOBE_PX },
  };
  await writeFile(META, JSON.stringify(meta, null, 2) + "\n");
  console.log(JSON.stringify(meta, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
