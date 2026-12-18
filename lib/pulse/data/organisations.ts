/**
 * International organisations, so stories can be filed and found by them. This is seed data: the
 * database is the source of truth, and ingestion (POST /ingest/articles) can add more.
 *
 * A story is linked to an organisation only when the story itself names it (headline, summary or
 * topics); nothing is inferred (an Olympics story is not linked to the IOC unless it names it).
 */
import type { Organisation } from "../types";

export type { Organisation };

export const ORGANISATION_KINDS: Record<string, string> = {
  "un-system": "United Nations system",
  intergovernmental: "Intergovernmental organisation",
  alliance: "Military alliance",
  "regional-bloc": "Regional bloc",
  "economic-forum": "Economic forum or group",
  financial: "International financial institution",
  court: "International court",
  scientific: "Scientific organisation",
  sports: "International sports body",
  humanitarian: "Humanitarian organisation",
};

const o = (id: string, name: string, acronym: string | undefined, kind: string, aliases?: string[]): Organisation => ({
  id, name, ...(acronym ? { acronym } : {}), kind, ...(aliases ? { aliases } : {}),
});

export const ORGANISATIONS: Organisation[] = [
  // United Nations system
  o("un", "United Nations", "UN", "un-system", ["UN General Assembly", "UN Security Council"]),
  o("who", "World Health Organization", "WHO", "un-system"),
  o("unesco", "United Nations Educational, Scientific and Cultural Organization", "UNESCO", "un-system"),
  o("unicef", "United Nations Children's Fund", "UNICEF", "un-system"),
  o("unhcr", "Office of the United Nations High Commissioner for Refugees", "UNHCR", "un-system", ["UN Refugee Agency"]),
  o("wfp", "World Food Programme", "WFP", "un-system"),
  o("fao", "Food and Agriculture Organization of the United Nations", "FAO", "un-system"),
  o("ilo", "International Labour Organization", "ILO", "un-system"),
  o("undp", "United Nations Development Programme", "UNDP", "un-system"),
  o("unep", "United Nations Environment Programme", "UNEP", "un-system"),
  o("unfccc", "United Nations Framework Convention on Climate Change", "UNFCCC", "un-system", ["UN climate convention"]),
  o("ipcc", "Intergovernmental Panel on Climate Change", "IPCC", "un-system"),
  o("wmo", "World Meteorological Organization", "WMO", "un-system"),
  o("itu", "International Telecommunication Union", "ITU", "un-system"),
  o("iaea", "International Atomic Energy Agency", "IAEA", "un-system"),
  o("imf", "International Monetary Fund", "IMF", "financial"),
  o("world-bank", "World Bank", undefined, "financial", ["World Bank Group"]),
  o("wto", "World Trade Organization", "WTO", "intergovernmental"),
  o("icj", "International Court of Justice", "ICJ", "court", ["World Court"]),
  o("international-criminal-court", "International Criminal Court", undefined, "court"),
  // Alliances, blocs and forums
  o("nato", "North Atlantic Treaty Organization", "NATO", "alliance"),
  o("eu", "European Union", "EU", "regional-bloc"),
  o("african-union", "African Union", "AU", "regional-bloc"),
  o("asean", "Association of Southeast Asian Nations", "ASEAN", "regional-bloc"),
  o("oas", "Organization of American States", "OAS", "regional-bloc"),
  o("arab-league", "League of Arab States", undefined, "regional-bloc", ["Arab League"]),
  o("gcc", "Gulf Cooperation Council", "GCC", "regional-bloc"),
  o("saarc", "South Asian Association for Regional Cooperation", "SAARC", "regional-bloc"),
  o("ecowas", "Economic Community of West African States", "ECOWAS", "regional-bloc"),
  o("mercosur", "Southern Common Market", "Mercosur", "regional-bloc"),
  o("caricom", "Caribbean Community", "CARICOM", "regional-bloc"),
  o("council-of-europe", "Council of Europe", undefined, "intergovernmental"),
  o("osce", "Organization for Security and Co-operation in Europe", "OSCE", "intergovernmental"),
  o("sco", "Shanghai Cooperation Organisation", "SCO", "intergovernmental"),
  o("commonwealth", "Commonwealth of Nations", undefined, "intergovernmental", ["The Commonwealth"]),
  o("oecd", "Organisation for Economic Co-operation and Development", "OECD", "intergovernmental"),
  o("opec", "Organization of the Petroleum Exporting Countries", "OPEC", "intergovernmental"),
  o("apec", "Asia-Pacific Economic Cooperation", "APEC", "economic-forum"),
  o("g7", "Group of Seven", "G7", "economic-forum"),
  o("g20", "Group of Twenty", "G20", "economic-forum"),
  o("brics", "BRICS", undefined, "economic-forum"),
  // Science, sport and humanitarian bodies
  o("cern", "European Organization for Nuclear Research", "CERN", "scientific"),
  o("esa", "European Space Agency", "ESA", "scientific"),
  o("ioc", "International Olympic Committee", "IOC", "sports"),
  o("fifa", "Fédération Internationale de Football Association", "FIFA", "sports"),
  o("icc-cricket", "International Cricket Council", undefined, "sports"),
  o("icrc", "International Committee of the Red Cross", "ICRC", "humanitarian"),
  o("interpol", "International Criminal Police Organization", "INTERPOL", "intergovernmental"),
];

/** Organisations each story names (story id → organisation ids). */
export const STORY_ORGANISATIONS: Record<string, string[]> = {
  "nato-hague-2025": ["nato"],
  "eu-ai-act": ["eu"],
  "eu-election-2024": ["eu"],
  "who-covid-emergency-ends": ["who"],
  "ipcc-ar6-synthesis": ["ipcc"],
  "africa-wild-polio-free": ["who"],
  "covid-pandemic": ["who"],
  "g20-hamburg-2017": ["g20"],
  "yoga-unesco": ["unesco"],
  "paris-agreement-adopted": ["unfccc"],
  "sdgs-adopted": ["un"],
  "ebola-pheic": ["who"],
  "higgs-announcement": ["cern"],
  "lhc-first-beam": ["cern"],
  "euro-launch": ["eu"],
  "www-proposal": ["cern"],
  "gorbachev-un-1988": ["un"],
  "udhr": ["un"],
  "un-founded": ["un"],
};

const BY_ID = new Map(ORGANISATIONS.map((x) => [x.id, x]));
export const organisationById = (id: string) => BY_ID.get(id);
