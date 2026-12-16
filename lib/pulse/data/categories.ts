import type { Category } from "../types";

/**
 * Category taxonomy. Add a category by appending an entry; everything (filters, pages, follow
 * lists) reads from this list.
 */
export const CATEGORIES: Category[] = [
  { slug: "politics", name: "Politics & Government", short: "Politics", description: "Elections, governments, legislation and public policy.", related: ["international-relations", "human-rights"] },
  { slug: "international-relations", name: "International Relations", short: "World affairs", description: "Diplomacy, summits, treaties and multilateral institutions.", related: ["politics", "defence"] },
  { slug: "business", name: "Business & Economy", short: "Business", description: "Markets, trade, companies and the global economy.", related: ["energy", "transportation"] },
  { slug: "technology", name: "Technology & Artificial Intelligence", short: "Tech & AI", description: "Computing, AI, the internet and the companies building them.", related: ["innovation", "science"] },
  { slug: "science", name: "Science & Research", short: "Science", description: "Discoveries, research and the institutions behind them.", related: ["space", "health"] },
  { slug: "space", name: "Space & Astronomy", short: "Space", description: "Missions, launches, observatories and exploration.", related: ["science", "innovation"] },
  { slug: "health", name: "Health & Medicine", short: "Health", description: "Public health, medicine, disease and care.", related: ["science", "human-rights"] },
  { slug: "environment", name: "Environment & Climate", short: "Climate", description: "Climate, ecosystems, conservation and environmental policy.", related: ["energy", "disasters"] },
  { slug: "education", name: "Education", short: "Education", description: "Schools, universities, learning and research training.", related: ["science", "lifestyle"] },
  { slug: "sports", name: "Sports", short: "Sports", description: "Tournaments, results and the people of sport.", related: ["entertainment", "lifestyle"] },
  { slug: "entertainment", name: "Entertainment & Culture", short: "Culture", description: "Film, music, arts, festivals and heritage.", related: ["lifestyle", "sports"] },
  { slug: "crime", name: "Crime & Security", short: "Crime", description: "Crime, justice, policing and public safety.", related: ["human-rights", "politics"] },
  { slug: "defence", name: "Defence & Security", short: "Defence", description: "Conflicts, armed forces, alliances and security policy.", related: ["international-relations", "human-rights"] },
  { slug: "transportation", name: "Transportation", short: "Transport", description: "Shipping, aviation, rail, roads and supply chains.", related: ["business", "energy"] },
  { slug: "energy", name: "Energy", short: "Energy", description: "Oil, gas, power, renewables and the energy transition.", related: ["environment", "business"] },
  { slug: "agriculture", name: "Agriculture", short: "Agriculture", description: "Farming, food production and food security.", related: ["environment", "business"] },
  { slug: "lifestyle", name: "Lifestyle", short: "Lifestyle", description: "Travel, food, wellbeing and everyday life.", related: ["entertainment", "health"] },
  { slug: "human-rights", name: "Human Rights", short: "Human rights", description: "Civil liberties, equality, humanitarian crises and justice.", related: ["politics", "defence"] },
  { slug: "innovation", name: "Innovation", short: "Innovation", description: "Inventions, industrial policy and new ways of doing things.", related: ["technology", "business"] },
  { slug: "disasters", name: "Disasters & Natural Events", short: "Disasters", description: "Earthquakes, storms, floods, fires and the response to them.", related: ["environment", "human-rights"] },
];

export const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));

export function categoryName(slug: string, short = false): string {
  const c = CATEGORY_BY_SLUG.get(slug);
  return c ? (short ? c.short : c.name) : slug;
}
