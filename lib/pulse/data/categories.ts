import type { Category, CategoryAlias } from "../types";

/**
 * The INITIAL category taxonomy (20 top-level categories and their subcategories).
 *
 * This is seed data, not a limit. The database is the source of truth: the API's taxonomy
 * (GET /news/taxonomy) can hold more categories and deeper subcategories, and the dashboard reads
 * whatever it returns. Add one here (or straight into the database) and every filter, page and
 * follow list picks it up; no component lists categories by hand.
 */

/** Subcategory slug: "<parent>--<name>", so the same name can live under two parents. */
export const subSlug = (parent: string, name: string) =>
  `${parent}--${name
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;

interface TopDef {
  slug: string;
  name: string;
  short: string;
  description: string;
  related: string[];
  subs: string[];
}

const TOP: TopDef[] = [
  {
    slug: "politics-governance", name: "Politics & Governance", short: "Politics",
    description: "Elections, governments, parliaments, policy, diplomacy and international relations.",
    related: ["law-justice", "defence-security", "society"],
    subs: ["Elections", "Governments", "Political parties", "Parliament", "Public policies", "Diplomacy", "International relations", "Protests", "Legislation", "Public administration"],
  },
  {
    slug: "defence-security", name: "Defence, Security & Conflicts", short: "Defence",
    description: "Wars, armed forces, alliances, terrorism, cyber and national security, and peace agreements.",
    related: ["politics-governance", "law-justice", "technology-ai"],
    subs: ["Wars", "Military developments", "Defence agreements", "NATO", "Terrorism", "National security", "Cybersecurity", "Intelligence", "Peace agreements", "International security"],
  },
  {
    slug: "business-economy", name: "Business, Economy & Finance", short: "Business",
    description: "The global economy, markets, banking, trade, companies, jobs and taxation.",
    related: ["energy-resources", "technology-ai", "real-estate-housing"],
    subs: ["Global economy", "Stock markets", "Banking", "Inflation", "Employment", "Startups", "Companies", "Mergers and acquisitions", "International trade", "Cryptocurrency", "Investments", "Taxation"],
  },
  {
    slug: "technology-ai", name: "Technology, AI & Innovation", short: "Tech & AI",
    description: "Artificial intelligence, computing, software, devices, chips and technological breakthroughs.",
    related: ["science-research", "business-economy", "space-astronomy"],
    subs: ["Artificial intelligence", "Robotics", "Software", "Smartphones", "Semiconductors", "Computing", "Cybersecurity", "Startups", "Consumer technology", "Technological breakthroughs"],
  },
  {
    slug: "science-research", name: "Science & Research", short: "Science",
    description: "Discoveries, experiments and publications across the sciences.",
    related: ["space-astronomy", "health-medicine", "technology-ai"],
    subs: ["Physics", "Chemistry", "Biology", "Mathematics", "Scientific discoveries", "Medical research", "Space research", "Scientific experiments", "Research publications"],
  },
  {
    slug: "health-medicine", name: "Health & Medicine", short: "Health",
    description: "Diseases, public health, hospitals, medicines, vaccines and health systems.",
    related: ["science-research", "society"],
    subs: ["Diseases", "Public health", "Hospitals", "Medical research", "Pharmaceuticals", "Mental health", "Healthcare policies", "Medical technology", "Vaccines", "Healthcare systems"],
  },
  {
    slug: "climate-environment", name: "Climate, Environment & Nature", short: "Climate",
    description: "Climate change, pollution, wildlife, conservation, oceans, forests and environmental policy.",
    related: ["energy-resources", "weather-natural-events", "agriculture-food"],
    subs: ["Climate change", "Pollution", "Wildlife", "Conservation", "Natural disasters", "Oceans", "Forests", "Biodiversity", "Renewable energy", "Environmental policies"],
  },
  {
    slug: "sports", name: "Sports", short: "Sports",
    description: "Tournaments, results, athletes, transfers and the business of sport.",
    related: ["entertainment-media", "culture-heritage"],
    subs: ["Cricket", "Football", "Basketball", "Tennis", "Badminton", "Athletics", "Olympics", "Motorsports", "Esports", "Sports tournaments", "Athletes", "Transfers", "Sports business"],
  },
  {
    slug: "entertainment-media", name: "Entertainment & Media", short: "Entertainment",
    description: "Film, television, music, streaming, gaming and the media industry.",
    related: ["culture-heritage", "lifestyle-consumer", "sports"],
    subs: ["Movies", "Television", "Music", "Celebrities", "Streaming platforms", "Gaming", "Animation", "Media companies", "Film industries", "Entertainment events"],
  },
  {
    slug: "culture-heritage", name: "Culture, Arts & Heritage", short: "Culture",
    description: "Literature, art, museums, architecture, languages, traditions, festivals and world heritage.",
    related: ["entertainment-media", "education", "society"],
    subs: ["Literature", "Art", "Museums", "Architecture", "Languages", "Traditions", "Festivals", "Cultural events", "World heritage", "Historical discoveries"],
  },
  {
    slug: "education", name: "Education & Academia", short: "Education",
    description: "Schools, universities, exams, scholarships, research institutions and education policy.",
    related: ["science-research", "society"],
    subs: ["Schools", "Universities", "Examinations", "Scholarships", "Research institutions", "Education policies", "Student developments", "Academic discoveries", "Educational technology"],
  },
  {
    slug: "society", name: "Society & Human Development", short: "Society",
    description: "Human rights, migration, poverty, demographics, social movements and public welfare.",
    related: ["politics-governance", "law-justice", "health-medicine"],
    subs: ["Human rights", "Migration", "Poverty", "Demographics", "Social movements", "Communities", "Urbanisation", "Public welfare", "Social developments"],
  },
  {
    slug: "transport-travel", name: "Transport, Travel & Aviation", short: "Transport",
    description: "Airlines, airports, railways, shipping, cars, tourism and infrastructure.",
    related: ["business-economy", "energy-resources"],
    subs: ["Airlines", "Airports", "Railways", "Shipping", "Automobiles", "Tourism", "Public transportation", "Infrastructure", "Aviation technology"],
  },
  {
    slug: "agriculture-food", name: "Agriculture & Food", short: "Food & farming",
    description: "Farming, crops, livestock, fisheries, food prices, food security and food safety.",
    related: ["climate-environment", "business-economy"],
    subs: ["Farming", "Food security", "Crops", "Livestock", "Fisheries", "Food prices", "Agricultural technology", "Food supply chains", "Food safety"],
  },
  {
    slug: "energy-resources", name: "Energy & Natural Resources", short: "Energy",
    description: "Oil, gas, electricity, nuclear, solar and wind power, mining and energy security.",
    related: ["climate-environment", "business-economy"],
    subs: ["Oil", "Natural gas", "Electricity", "Nuclear energy", "Solar energy", "Wind energy", "Mining", "Minerals", "Energy security", "Power infrastructure"],
  },
  {
    slug: "law-justice", name: "Law & Justice", short: "Law",
    description: "Courts, major cases, legislation, constitutions, regulation and international law.",
    related: ["politics-governance", "society"],
    subs: ["Courts", "Major legal cases", "Legislation", "Constitutional matters", "Regulations", "International law", "Human rights litigation", "Legal reforms"],
  },
  {
    slug: "space-astronomy", name: "Space & Astronomy", short: "Space",
    description: "Space agencies, launches, satellites, planetary exploration and astrophysics.",
    related: ["science-research", "technology-ai"],
    subs: ["NASA", "ESA", "ISRO", "SpaceX", "Satellites", "Astronomy", "Planetary exploration", "Space missions", "Astrophysics"],
  },
  {
    slug: "weather-natural-events", name: "Weather & Natural Events", short: "Weather",
    description: "Forecasts, cyclones, earthquakes, floods, heatwaves, volcanoes and extreme weather.",
    related: ["climate-environment", "society"],
    subs: ["Weather forecasts", "Cyclones", "Hurricanes", "Earthquakes", "Floods", "Heatwaves", "Volcanic activity", "Extreme weather", "Natural event monitoring"],
  },
  {
    slug: "real-estate-housing", name: "Real Estate & Housing", short: "Housing",
    description: "Property and rental markets, affordability, construction, urban planning and housing policy.",
    related: ["business-economy", "society"],
    subs: ["Property markets", "Housing affordability", "Construction", "Urban planning", "Rental markets", "Housing policies", "Commercial real estate"],
  },
  {
    slug: "lifestyle-consumer", name: "Lifestyle & Consumer Affairs", short: "Lifestyle",
    description: "Fashion, retail, consumer products, food culture, personal tech and consumer protection.",
    related: ["entertainment-media", "business-economy"],
    subs: ["Fashion", "Retail", "Consumer products", "Food culture", "Personal technology", "Consumer protection", "Lifestyle developments", "Consumer trends"],
  },
];

/** Every category, top level first, then each one's subcategories (`parent` set). */
export const CATEGORIES: Category[] = [
  ...TOP.map(({ slug, name, short, description, related }) => ({ slug, name, short, description, related })),
  ...TOP.flatMap((t) => t.subs.map((name) => ({ slug: subSlug(t.slug, name), name, short: name, description: "", related: [], parent: t.slug }))),
];

/**
 * Category slugs used before 2026-12-17, kept working everywhere (saved follows, links, the
 * ingestion contract). Where an old category split, it points to the closest new one.
 */
export const CATEGORY_ALIASES: CategoryAlias[] = [
  { alias: "politics", to: "politics-governance" },
  { alias: "international-relations", to: "politics-governance" },
  { alias: "defence", to: "defence-security" },
  { alias: "crime", to: "law-justice" },
  { alias: "business", to: "business-economy" },
  { alias: "technology", to: "technology-ai" },
  { alias: "innovation", to: "technology-ai" },
  { alias: "science", to: "science-research" },
  { alias: "space", to: "space-astronomy" },
  { alias: "health", to: "health-medicine" },
  { alias: "environment", to: "climate-environment" },
  { alias: "disasters", to: "weather-natural-events" },
  { alias: "entertainment", to: "entertainment-media" },
  { alias: "human-rights", to: "society" },
  { alias: "transportation", to: "transport-travel" },
  { alias: "energy", to: "energy-resources" },
  { alias: "agriculture", to: "agriculture-food" },
  { alias: "lifestyle", to: "lifestyle-consumer" },
];
