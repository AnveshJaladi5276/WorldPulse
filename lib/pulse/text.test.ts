import { expect, it } from "vitest";
import { DEMO_EVENTS, DEMO_STORIES } from "./data/demoStories";
import { createNewsService } from "./newsService";
import { correct, plainWords, startsWord } from "./text";

it("compares words without accents, capitals or punctuation", () => {
  expect(plainWords("  U.K. — São Tomé’s!")).toBe("uk sao tomes");
  expect(startsWord("New York City", "york c")).toBe(true);
  expect(startsWord("Romania", "oman")).toBe(false);
});

it("puts corrections into the search as it was typed", () => {
  expect(correct("Tsunmai, 26 December 2004", { tsunmai: "tsunami" })).toBe("tsunami, 26 December 2004");
  expect(correct("change", {})).toBe("change");
});

it("suggests whole names, and countries by their everyday names", () => {
  const s = createNewsService({ stories: DEMO_STORIES, events: DEMO_EVENTS });
  const countries = (q: string) => s.suggest(q, 20).filter((x) => x.kind === "country").map((x) => x.label);
  expect(countries("oman")).toEqual(["Oman"]);
  expect(countries("uk")).toContain("United Kingdom");
  expect(s.query({ text: "putin" })).toEqual([]);
});
