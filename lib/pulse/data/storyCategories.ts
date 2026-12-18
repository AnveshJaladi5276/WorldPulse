import { subSlug } from "./categories.ts";

/**
 * How each curated story is classified (reviewed 2026-12-17): one primary top-level category,
 * any secondary top-level categories, and subcategories written as "parent:Name" (checked by tests).
 * The story's previous single category is kept in `was`, for the audit report.
 */
export interface Classification {
  primary: string;
  secondary?: string[];
  subs: string[];
  /** Category before the 2026-12-17 review. */
  was: string;
}

export const STORY_CATEGORIES: Record<string, Classification> = {
  "nato-hague-2025": { was: "defence", primary: "defence-security", secondary: ["politics-governance"], subs: ["defence-security:NATO", "defence-security:Defence agreements", "politics-governance:Diplomacy"] },
  "cannes-2025-panahi": { was: "entertainment", primary: "entertainment-media", secondary: ["culture-heritage"], subs: ["entertainment-media:Movies", "entertainment-media:Entertainment events", "culture-heritage:Cultural events"] },
  "kumbh-2025": { was: "entertainment", primary: "culture-heritage", secondary: ["society"], subs: ["culture-heritage:Festivals", "culture-heritage:Traditions"] },
  "eu-ai-act": { was: "technology", primary: "technology-ai", secondary: ["law-justice", "politics-governance"], subs: ["technology-ai:Artificial intelligence", "law-justice:Regulations", "politics-governance:Legislation"] },
  "paris-2024-opening": { was: "sports", primary: "sports", secondary: ["culture-heritage"], subs: ["sports:Olympics", "culture-heritage:Cultural events"] },
  "eu-election-2024": { was: "politics", primary: "politics-governance", subs: ["politics-governance:Elections", "politics-governance:Parliament"] },
  "c3s-2023-warmest": { was: "environment", primary: "climate-environment", secondary: ["science-research"], subs: ["climate-environment:Climate change", "science-research:Research publications"] },
  "cwc-2023-final": { was: "sports", primary: "sports", subs: ["sports:Cricket", "sports:Sports tournaments"] },
  "chandrayaan-3": { was: "space", primary: "space-astronomy", secondary: ["science-research"], subs: ["space-astronomy:ISRO", "space-astronomy:Space missions", "space-astronomy:Planetary exploration"] },
  "who-covid-emergency-ends": { was: "health", primary: "health-medicine", subs: ["health-medicine:Public health", "health-medicine:Diseases"] },
  "germany-nuclear-exit": { was: "energy", primary: "energy-resources", secondary: ["politics-governance"], subs: ["energy-resources:Nuclear energy", "politics-governance:Public policies"] },
  "ipcc-ar6-synthesis": { was: "environment", primary: "climate-environment", secondary: ["science-research"], subs: ["climate-environment:Climate change", "science-research:Research publications"] },
  "chatgpt-release": { was: "technology", primary: "technology-ai", subs: ["technology-ai:Artificial intelligence", "technology-ai:Software", "technology-ai:Consumer technology"] },
  "chips-act": { was: "innovation", primary: "technology-ai", secondary: ["business-economy", "politics-governance"], subs: ["technology-ai:Semiconductors", "politics-governance:Legislation"] },
  "webb-first-images": { was: "space", primary: "space-astronomy", secondary: ["science-research"], subs: ["space-astronomy:NASA", "space-astronomy:Astronomy", "space-astronomy:Astrophysics"] },
  "russia-invades-ukraine": { was: "defence", primary: "defence-security", secondary: ["politics-governance"], subs: ["defence-security:Wars", "defence-security:International security", "politics-governance:International relations"] },
  "webb-launch": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:NASA", "space-astronomy:ESA", "space-astronomy:Space missions"] },
  "ports-backlog-2021": { was: "transportation", primary: "transport-travel", secondary: ["business-economy"], subs: ["transport-travel:Shipping", "business-economy:International trade"] },
  "crew-dragon-demo2": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:SpaceX", "space-astronomy:NASA", "space-astronomy:Space missions"] },
  "africa-wild-polio-free": { was: "health", primary: "health-medicine", subs: ["health-medicine:Vaccines", "health-medicine:Public health", "health-medicine:Diseases"] },
  "covid-pandemic": { was: "health", primary: "health-medicine", subs: ["health-medicine:Diseases", "health-medicine:Public health"] },
  "sycamore-2019": { was: "science", primary: "science-research", secondary: ["technology-ai"], subs: ["science-research:Physics", "science-research:Scientific experiments", "technology-ai:Computing"] },
  "climate-strike-2019": { was: "environment", primary: "climate-environment", secondary: ["society", "politics-governance"], subs: ["climate-environment:Climate change", "society:Social movements", "politics-governance:Protests"] },
  "thai-election-2019": { was: "politics", primary: "politics-governance", subs: ["politics-governance:Elections"] },
  "hurricane-florence": { was: "disasters", primary: "weather-natural-events", subs: ["weather-natural-events:Hurricanes", "weather-natural-events:Floods"] },
  "womens-march-2018": { was: "human-rights", primary: "society", secondary: ["politics-governance"], subs: ["society:Social movements", "society:Human rights", "politics-governance:Protests"] },
  "g20-hamburg-2017": { was: "international-relations", primary: "politics-governance", secondary: ["business-economy"], subs: ["politics-governance:Diplomacy", "politics-governance:International relations", "business-economy:Global economy"] },
  "india-gst": { was: "business", primary: "business-economy", secondary: ["politics-governance"], subs: ["business-economy:Taxation", "politics-governance:Public policies"] },
  "yoga-unesco": { was: "lifestyle", primary: "culture-heritage", secondary: ["lifestyle-consumer"], subs: ["culture-heritage:World heritage", "culture-heritage:Traditions"] },
  "paris-agreement-in-force": { was: "environment", primary: "climate-environment", secondary: ["law-justice", "politics-governance"], subs: ["climate-environment:Climate change", "climate-environment:Environmental policies", "law-justice:International law"] },
  "mosul-offensive": { was: "defence", primary: "defence-security", secondary: ["society"], subs: ["defence-security:Wars", "defence-security:Military developments"] },
  "panama-papers": { was: "crime", primary: "law-justice", secondary: ["business-economy"], subs: ["business-economy:Taxation", "business-economy:Banking"] },
  "falcon9-landing": { was: "space", primary: "space-astronomy", secondary: ["technology-ai"], subs: ["space-astronomy:SpaceX", "technology-ai:Technological breakthroughs"] },
  "paris-agreement-adopted": { was: "environment", primary: "climate-environment", secondary: ["politics-governance", "law-justice"], subs: ["climate-environment:Climate change", "climate-environment:Environmental policies", "politics-governance:Diplomacy", "law-justice:International law"] },
  "sdgs-adopted": { was: "education", primary: "society", secondary: ["politics-governance", "education"], subs: ["society:Poverty", "society:Social developments", "politics-governance:Diplomacy", "education:Education policies"] },
  "malala-nobel": { was: "education", primary: "education", secondary: ["society"], subs: ["education:Student developments", "society:Human rights"] },
  "mars-orbiter-mission": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:ISRO", "space-astronomy:Planetary exploration", "space-astronomy:Space missions"] },
  "ebola-pheic": { was: "health", primary: "health-medicine", subs: ["health-medicine:Diseases", "health-medicine:Public health"] },
  "world-cup-2014-final": { was: "sports", primary: "sports", subs: ["sports:Football", "sports:Sports tournaments"] },
  "higgs-announcement": { was: "science", primary: "science-research", subs: ["science-research:Physics", "science-research:Scientific discoveries"] },
  "sts-135-landing": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:NASA", "space-astronomy:Space missions"] },
  "tohoku-2011": { was: "disasters", primary: "weather-natural-events", secondary: ["energy-resources"], subs: ["weather-natural-events:Earthquakes", "energy-resources:Nuclear energy"] },
  "arab-spring-tunisia": { was: "politics", primary: "politics-governance", secondary: ["society"], subs: ["politics-governance:Protests", "society:Social movements"] },
  "pakistan-floods-2010": { was: "disasters", primary: "weather-natural-events", subs: ["weather-natural-events:Floods", "weather-natural-events:Extreme weather"] },
  "haiti-earthquake-2010": { was: "disasters", primary: "weather-natural-events", subs: ["weather-natural-events:Earthquakes"] },
  "lhc-first-beam": { was: "science", primary: "science-research", subs: ["science-research:Physics", "science-research:Scientific experiments"] },
  "lehman-bankruptcy": { was: "business", primary: "business-economy", subs: ["business-economy:Banking", "business-economy:Companies", "business-economy:Stock markets"] },
  "beijing-2008-opening": { was: "sports", primary: "sports", secondary: ["culture-heritage"], subs: ["sports:Olympics", "culture-heritage:Cultural events"] },
  "tsunami-2004": { was: "disasters", primary: "weather-natural-events", subs: ["weather-natural-events:Earthquakes"] },
  "human-genome-complete": { was: "science", primary: "science-research", secondary: ["health-medicine"], subs: ["science-research:Biology", "science-research:Scientific discoveries", "health-medicine:Medical research"] },
  "columbia-disaster": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:NASA", "space-astronomy:Space missions"] },
  "wikipedia-launch": { was: "technology", primary: "technology-ai", secondary: ["education"], subs: ["technology-ai:Software", "education:Educational technology"] },
  "euro-launch": { was: "business", primary: "business-economy", secondary: ["politics-governance"], subs: ["business-economy:Global economy", "business-economy:Banking"] },
  "kyoto-protocol": { was: "environment", primary: "climate-environment", secondary: ["politics-governance", "law-justice"], subs: ["climate-environment:Climate change", "climate-environment:Environmental policies", "law-justice:International law"] },
  "hubble-launch": { was: "space", primary: "space-astronomy", secondary: ["science-research"], subs: ["space-astronomy:NASA", "space-astronomy:Astronomy", "space-astronomy:Space missions"] },
  "mandela-released": { was: "human-rights", primary: "society", secondary: ["politics-governance"], subs: ["society:Human rights", "society:Social movements"] },
  "berlin-wall-falls": { was: "politics", primary: "politics-governance", subs: ["politics-governance:Protests", "politics-governance:International relations"] },
  "www-proposal": { was: "technology", primary: "technology-ai", secondary: ["science-research"], subs: ["technology-ai:Software", "technology-ai:Computing", "technology-ai:Technological breakthroughs"] },
  "gorbachev-un-1988": { was: "international-relations", primary: "politics-governance", secondary: ["defence-security"], subs: ["politics-governance:Diplomacy", "politics-governance:International relations", "defence-security:International security"] },
  "montreal-protocol": { was: "environment", primary: "climate-environment", secondary: ["law-justice"], subs: ["climate-environment:Pollution", "climate-environment:Environmental policies", "law-justice:International law"] },
  "chernobyl": { was: "energy", primary: "energy-resources", secondary: ["climate-environment", "health-medicine"], subs: ["energy-resources:Nuclear energy", "climate-environment:Pollution"] },
  "challenger-disaster": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:NASA", "space-astronomy:Space missions"] },
  "sts-1": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:NASA", "space-astronomy:Space missions"] },
  "borlaug-nobel": { was: "agriculture", primary: "agriculture-food", secondary: ["science-research"], subs: ["agriculture-food:Food security", "agriculture-food:Crops", "agriculture-food:Agricultural technology"] },
  "apollo-11": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:NASA", "space-astronomy:Space missions"] },
  "sputnik-1": { was: "space", primary: "space-astronomy", subs: ["space-astronomy:Satellites", "space-astronomy:Space missions"] },
  "everest-1953": { was: "sports", primary: "sports", subs: ["sports:Athletes"] },
  "udhr": { was: "human-rights", primary: "society", secondary: ["law-justice", "politics-governance"], subs: ["society:Human rights", "law-justice:International law"] },
  "india-independence": { was: "politics", primary: "politics-governance", subs: ["politics-governance:Governments"] },
  "un-founded": { was: "international-relations", primary: "politics-governance", secondary: ["defence-security"], subs: ["politics-governance:International relations", "politics-governance:Diplomacy", "defence-security:International security"] },
};

/** "sports:Cricket" → "sports--cricket". */
export const subRef = (ref: string) => {
  const i = ref.indexOf(":");
  return subSlug(ref.slice(0, i), ref.slice(i + 1));
};
