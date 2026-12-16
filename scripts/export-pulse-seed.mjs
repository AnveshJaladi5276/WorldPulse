// Writes backend/app/seed/curated.json from the TypeScript taxonomy and curated stories, so the
// database is seeded from the same records the frontend was built and tested with.
// Run: npm run seed:export   (a unit test fails if the JSON is out of date)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSeed } from "../lib/pulse/data/seed.ts";

const out = fileURLToPath(new URL("../backend/app/seed/curated.json", import.meta.url));
writeFileSync(out, JSON.stringify(buildSeed(), null, 2) + "\n", "utf8");
console.log(`wrote ${out}`);
