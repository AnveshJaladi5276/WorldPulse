import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSeed } from "./seed";

describe("backend seed", () => {
  it("matches the TypeScript data (run `npm run seed:export` after editing it)", () => {
    const file = JSON.parse(readFileSync(new URL("../../../backend/app/seed/curated.json", import.meta.url), "utf8"));
    expect(file).toEqual(JSON.parse(JSON.stringify(buildSeed())));
  });
});
