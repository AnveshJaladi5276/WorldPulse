import type { Publisher } from "../types";

/**
 * Publishers of the demo stories' links. Type and home country describe the organisation itself;
 * homepages are the sites the links already point to. A new publisher (e.g. from ingestion) is
 * registered by the backend on first sight.
 */
export const PUBLISHERS: Publisher[] = [
  { name: "Wikipedia", type: "reference", homepage: "https://en.wikipedia.org" },
  { name: "NASA", type: "public-body", homepage: "https://www.nasa.gov", country: "US" },
  { name: "ISRO", type: "public-body", homepage: "https://www.isro.gov.in", country: "IN" },
  { name: "Copernicus Climate Change Service", type: "public-body", homepage: "https://climate.copernicus.eu", country: "EU" },
  { name: "CERN", type: "research", homepage: "https://home.cern" },
  { name: "World Health Organization", type: "intergovernmental", homepage: "https://www.who.int" },
  { name: "UNFCCC", type: "intergovernmental", homepage: "https://unfccc.int" },
  // Added in the source audit (Stage 4). Homepages are the sites of the pages that were read.
  { name: "NATO", type: "intergovernmental", homepage: "https://www.nato.int" },
  { name: "European Commission", type: "public-body", homepage: "https://commission.europa.eu", country: "EU" },
  { name: "European Parliament", type: "public-body", homepage: "https://www.europarl.europa.eu", country: "EU" },
  { name: "International Olympic Committee", type: "sports-body", homepage: "https://www.olympics.com/ioc" },
  { name: "International Cricket Council", type: "sports-body", homepage: "https://www.icc-cricket.com" },
  { name: "Al Jazeera", type: "broadcaster", homepage: "https://www.aljazeera.com", country: "QA" },
  { name: "NPR", type: "broadcaster", homepage: "https://www.npr.org", country: "US" },
  { name: "Akashvani News", type: "broadcaster", homepage: "https://newsonair.gov.in", country: "IN" },
  { name: "Business Standard", type: "newspaper", homepage: "https://www.business-standard.com", country: "IN" },
  { name: "Live Science", type: "digital-news", homepage: "https://www.livescience.com" },
  { name: "German Federal Government", type: "public-body", homepage: "https://www.bundesregierung.de", country: "DE" },
  { name: "Intergovernmental Panel on Climate Change", type: "intergovernmental", homepage: "https://www.ipcc.ch" },
  { name: "European Space Agency", type: "intergovernmental", homepage: "https://www.esa.int" },
  { name: "United Nations", type: "intergovernmental", homepage: "https://news.un.org" },
  { name: "The White House", type: "public-body", homepage: "https://bidenwhitehouse.archives.gov", country: "US" },
  { name: "OpenAI", type: "company", homepage: "https://openai.com", country: "US" },
  { name: "Radio Free Asia", type: "broadcaster", homepage: "https://www.rfa.org", country: "US" },
  { name: "Carbon Brief", type: "digital-news", homepage: "https://www.carbonbrief.org", country: "GB" },
  { name: "Fortune", type: "magazine", homepage: "https://fortune.com", country: "US" },
  { name: "TechCrunch", type: "digital-news", homepage: "https://techcrunch.com", country: "US" },
  { name: "Space.com", type: "digital-news", homepage: "https://www.space.com" },
  { name: "CBS News", type: "broadcaster", homepage: "https://www.cbsnews.com", country: "US" },
  { name: "FreightWaves", type: "digital-news", homepage: "https://www.freightwaves.com", country: "US" },
  { name: "Marketplace", type: "broadcaster", homepage: "https://www.marketplace.org", country: "US" },
  { name: "Nature", type: "journal", homepage: "https://www.nature.com", country: "GB" },
  { name: "US National Weather Service", type: "public-body", homepage: "https://www.weather.gov", country: "US" },
  { name: "South African Government", type: "public-body", homepage: "https://www.gov.za", country: "ZA" },
  { name: "Press Information Bureau", type: "public-body", homepage: "https://www.pib.gov.in", country: "IN" },
  { name: "PBS News", type: "broadcaster", homepage: "https://www.pbs.org/newshour", country: "US" },
  { name: "The Christian Science Monitor", type: "newspaper", homepage: "https://www.csmonitor.com", country: "US" },
  { name: "Bloomberg", type: "news-agency", homepage: "https://www.bloomberg.com", country: "US" },
  { name: "Boston.com", type: "digital-news", homepage: "https://www.boston.com", country: "US" },
  { name: "Scroll.in", type: "digital-news", homepage: "https://scroll.in", country: "IN" },
  { name: "The Jakarta Post", type: "newspaper", homepage: "https://www.thejakartapost.com", country: "ID" },
  { name: "Eos", type: "magazine", homepage: "https://eos.org", country: "US" },
  { name: "Operation Inherent Resolve", type: "intergovernmental", homepage: "https://www.inherentresolve.mil" },
  { name: "MPR News", type: "broadcaster", homepage: "https://www.mprnews.org", country: "US" },
  { name: "International Consortium of Investigative Journalists", type: "digital-news", homepage: "https://www.icij.org", country: "US" },
  { name: "US Air Force", type: "public-body", homepage: "https://www.af.mil", country: "US" },
  { name: "The Daily Star", type: "newspaper", homepage: "https://www.thedailystar.net", country: "BD" },
  { name: "The Nobel Prize", type: "other", homepage: "https://www.nobelprize.org" },
  { name: "Physics World", type: "magazine", homepage: "https://physicsworld.com", country: "GB" },
  { name: "Scientific American", type: "magazine", homepage: "https://www.scientificamerican.com", country: "US" },
  { name: "Sky Sports", type: "broadcaster", homepage: "https://www.skysports.com", country: "GB" },
  { name: "American Institute of Physics", type: "research", homepage: "https://www.aip.org", country: "US" },
];

export const publisherByName = (name: string) => PUBLISHERS.find((p) => p.name.toLowerCase() === name.toLowerCase());
