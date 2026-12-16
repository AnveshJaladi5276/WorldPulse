// Builds web-ready Earth textures from the originals in assets-source/earth/ (git-ignored, see
// ASSET_CREDITS.md for where to download them). Output: public/assets/earth/{lg,sm}-*.webp
import sharp from "sharp";
import { mkdirSync, statSync } from "node:fs";

const SRC = "assets-source/earth";
const OUT = "public/assets/earth";
mkdirSync(OUT, { recursive: true });

const jobs = [
  // name, source, sizes [lg, sm], options
  ["day", "8k_earth_daymap.jpg", [4096, 2048], { quality: 82 }],
  ["night", "8k_earth_nightmap.jpg", [4096, 2048], { quality: 80 }],
  ["clouds", "8k_earth_clouds.jpg", [4096, 2048], { quality: 62, grey: true }],
  ["normal", "2k_earth_normal_map.tif", [2048, 1024], { quality: 90 }],
  ["specular", "2k_earth_specular_map.tif", [2048, 1024], { quality: 85, grey: true }],
];

for (const [name, file, [lg, sm], o] of jobs) {
  for (const [tier, w] of [["lg", lg], ["sm", sm]]) {
    let img = sharp(`${SRC}/${file}`).resize(w, w / 2, { kernel: "lanczos3" });
    if (o.grey) img = img.greyscale();
    const out = `${OUT}/${tier}-${name}.webp`;
    await img.webp({ quality: o.quality, effort: 6 }).toFile(out);
    console.log(out, `${w}x${w / 2}`, `${(statSync(out).size / 1024).toFixed(0)} KB`);
  }
}
