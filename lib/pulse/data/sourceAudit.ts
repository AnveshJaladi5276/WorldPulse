import type { FuzzyDate, SourceLink, SourceRole, SourceType } from "../types";
import { publisherByName } from "./publishers.ts";

/**
 * SOURCE AUDIT (Stage 4). One entry per audited story.
 *
 * Every link here was opened and read on the date given, and supports the story's summary.
 * Headlines, dates and authors are copied exactly as printed on the page; an author is recorded
 * only when the page names a person. `method` says how the page was read: "http" (fetched and
 * parsed by scripts/check-sources.mjs, which can re-check it) or "browser" (read in a browser,
 * because the page needs scripts or blocks automated requests).
 *
 * - `sources`: the story's original sources, primary first.
 * - `background`: earlier links that are general pages rather than reports of this event. They
 *   move to background reading, never deleted.
 * - `notes`: what was tried and not used, so a later audit doesn't repeat it.
 * The story's Wikipedia link stays as background reading.
 */

export interface AuditEntry {
  batch: number;
  sources: SourceLink[];
  background?: string[];
  notes?: string[];
}

interface Read {
  publisher: string;
  url: string;
  role: Exclude<SourceRole, "background">;
  type: SourceType;
  headline: string;
  published?: string;
  author?: string;
  on: string;
  method: "http" | "browser";
}

const date = (v: string): FuzzyDate => ({ value: v, precision: v.length === 4 ? "year" : v.length === 7 ? "month" : "day" });

const OFFICIAL = new Set(["public-body", "intergovernmental", "research", "sports-body"]);

function read(r: Read): SourceLink {
  const type = publisherByName(r.publisher)?.type;
  if (!type) throw new Error(`unknown publisher ${r.publisher}: add it to publishers.ts`);
  return {
    publisher: r.publisher,
    url: r.url,
    kind: OFFICIAL.has(type) ? "official" : "publisher",
    publisherType: type,
    role: r.role,
    sourceType: r.type,
    headline: r.headline,
    ...(r.author ? { author: r.author } : {}),
    ...(r.published ? { published: date(r.published) } : {}),
    verification: "verified",
    checked: { on: r.on, method: r.method },
  };
}

const B1 = "2026-12-17";
const B2 = "2026-12-18";
const B3 = "2026-12-18";
const B4 = "2026-12-18";

export const SOURCE_AUDIT: Record<string, AuditEntry> = {
  // ---- Batch 1 ------------------------------------------------------------------------------
  "nato-hague-2025": {
    batch: 1,
    sources: [
      read({ publisher: "NATO", url: "https://www.nato.int/en/about-us/official-texts-and-resources/official-texts/2025/06/25/the-hague-summit-declaration", role: "primary", type: "official-document", headline: "The Hague Summit Declaration", published: "2025-06-25", on: B1, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/news/2025/6/25/nato-commits-to-major-defence-spending-hike-sought-by-trump", role: "secondary", type: "news-report", headline: "NATO commits to major defence spending hike sought by Trump", published: "2025-06-25", on: B1, method: "http" }),
    ],
  },
  "cannes-2025-panahi": {
    batch: 1,
    sources: [
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/news/2025/5/24/iranian-film-it-was-just-an-accident-wins-palme-dor-at-cannes", role: "secondary", type: "news-report", headline: "Iranian film, It was Just an Accident, wins Palme D’Or at Cannes festival", published: "2025-05-24", on: B1, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2025/05/24/nx-s1-5410502/jafar-panahi-it-was-just-an-accident-cannes", role: "secondary", type: "news-report", headline: "Iranian director Jafar Panahi's 'It Was Just An Accident' wins Palme d'Or at Cannes", published: "2025-05-24", author: "Chloe Veltman", on: B1, method: "http" }),
    ],
    notes: ["The festival's own awards page (festival-cannes.com/en/retrospective/2025/awards/) showed a security check to both the script and the browser, so it could not be read and is not used."],
  },
  "kumbh-2025": {
    batch: 1,
    sources: [
      read({ publisher: "Akashvani News", url: "https://newsonair.gov.in/mahakumbh-2025-concludes-in-prayagraj-with-grand-mahashivratri-dip/", role: "secondary", type: "news-report", headline: "Mahakumbh 2025 concludes in Prayagraj with grand Mahashivratri dip", published: "2025-02-27", on: B1, method: "http" }),
      read({ publisher: "Business Standard", url: "https://www.business-standard.com/india-news/maha-kumbh-ends-on-note-of-devotion-tradition-tech-some-controversy-125022600720_1.html", role: "secondary", type: "news-report", headline: "Maha Kumbh ends on note of devotion, tradition, tech, some controversy", published: "2025-02-26", on: B1, method: "http" }),
    ],
    notes: ["No official festival or government page was read yet; a PIB document turned up in search but was not opened."],
  },
  "eu-ai-act": {
    batch: 1,
    sources: [
      read({ publisher: "European Commission", url: "https://commission.europa.eu/news-and-media/news/ai-act-enters-force-2024-08-01_en", role: "primary", type: "official-page", headline: "AI Act enters into force", published: "2024-08-01", on: B1, method: "http" }),
      read({ publisher: "European Commission", url: "https://digital-strategy.ec.europa.eu/en/news/european-artificial-intelligence-act-comes-force", role: "primary", type: "official-page", headline: "European Artificial Intelligence Act comes into force", on: B1, method: "http" }),
    ],
    notes: ["No independent news report was found in this batch."],
  },
  "paris-2024-opening": {
    batch: 1,
    sources: [
      read({ publisher: "International Olympic Committee", url: "https://www.olympics.com/ioc/news/paris-2024-olympic-games-opening-ceremony-flame-cauldron", role: "primary", type: "news-report", headline: "Paris 2024 welcomes the world in ground-breaking Opening Ceremony on the Seine", published: "2024-07-27", on: B1, method: "browser" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2024/07/26/g-s1-13520/olympic-games-opening-ceremony-2024-paris", role: "secondary", type: "news-report", headline: "An ambitious Olympics opening ceremony showboats French culture on the Seine River", published: "2024-07-26", author: "Emma Bowman", on: B1, method: "http" }),
    ],
  },
  "eu-election-2024": {
    batch: 1,
    sources: [
      read({ publisher: "European Parliament", url: "https://www.europarl.europa.eu/news/en/press-room/20240710IPR22804/the-european-parliament-begins-its-tenth-term", role: "primary", type: "press-release", headline: "The European Parliament begins its tenth term", published: "2024-07-16", on: B1, method: "browser" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2024/06/10/nx-s1-4998253/european-union-eu-parliament-elections-takeaways", role: "secondary", type: "news-report", headline: "Takeaways from the European parliamentary elections", published: "2024-06-10", author: "Willem Marx", on: B1, method: "http" }),
    ],
  },
  "c3s-2023-warmest": {
    batch: 1,
    sources: [
      read({ publisher: "Copernicus Climate Change Service", url: "https://climate.copernicus.eu/copernicus-2023-hottest-year-record", role: "primary", type: "press-release", headline: "Copernicus: 2023 is the hottest year on record, with global temperatures close to the 1.5°C limit", published: "2024-01-09", on: B1, method: "browser" }),
      read({ publisher: "Copernicus Climate Change Service", url: "https://climate.copernicus.eu/global-climate-highlights-2023", role: "primary", type: "official-document", headline: "Global Climate Highlights 2023", on: B1, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/news/2024/1/9/2023-shatters-record-for-worlds-warmest-year-eu-climate-agency", role: "secondary", type: "news-report", headline: "2023 shatters record for world’s warmest year: EU climate agency", published: "2024-01-09", on: B1, method: "http" }),
    ],
  },
  "cwc-2023-final": {
    batch: 1,
    sources: [
      read({ publisher: "International Cricket Council", url: "https://www.icc-cricket.com/news/awesome-australia-beat-india-to-win-the-icc-mens-cricket-world-cup", role: "primary", type: "news-report", headline: "Awesome Australia beat India to win the ICC Men’s Cricket World Cup", published: "2023-11-19", on: B1, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/sports/2023/11/19/icc-cricket-world-cup-2023-final-australia-beat-india-for-sixth-title", role: "secondary", type: "news-report", headline: "Australia beat India by six wickets for sixth ICC Cricket World Cup title", published: "2023-11-19", on: B1, method: "http" }),
    ],
  },
  "chandrayaan-3": {
    batch: 1,
    sources: [
      read({ publisher: "ISRO", url: "https://www.isro.gov.in/Chandrayaan3.html", role: "primary", type: "official-page", headline: "Chandrayaan-3", on: B1, method: "browser" }),
      read({ publisher: "Live Science", url: "https://www.livescience.com/space/the-moon/india-lands-on-moon-chandrayaan-3-becomes-worlds-1st-spacecraft-to-land-near-lunar-south-pole", role: "secondary", type: "news-report", headline: "India lands on moon! Chandrayaan-3 becomes world's 1st spacecraft to land near lunar south pole", published: "2023-08-23", author: "Sharmila Kuthunur", on: B1, method: "http" }),
    ],
    background: ["https://www.isro.gov.in/Chandrayaan3_Details.html"],
    notes: [
      "ISRO's mission page reports the soft landing on 23 August 2023; the south pole and 'fourth country' come from the Live Science report.",
      "ISRO's Chandrayaan-3 details page describes the mission, not the landing, so it moved to background reading.",
    ],
  },
  "who-covid-emergency-ends": {
    batch: 1,
    sources: [
      read({ publisher: "World Health Organization", url: "https://www.who.int/news/item/05-05-2023-statement-on-the-fifteenth-meeting-of-the-international-health-regulations-(2005)-emergency-committee-regarding-the-coronavirus-disease-(covid-19)-pandemic", role: "primary", type: "statement", headline: "Statement on the fifteenth meeting of the IHR (2005) Emergency Committee on the COVID-19 pandemic", published: "2023-05-05", on: B1, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/sections/goatsandsoda/2023/05/05/1174269442/who-ends-global-health-emergency-declaration-for-covid-19", role: "secondary", type: "news-report", headline: "WHO ends global health emergency declaration for COVID-19", published: "2023-05-05", author: "Giulia Heyward", on: B1, method: "http" }),
    ],
    background: ["https://www.who.int/emergencies/diseases/novel-coronavirus-2019"],
    notes: [
      "WHO's COVID-19 topic page does not report the end of the emergency, so it moved to background reading.",
      "CIDRAP's report blocked automated requests (403) and is not used.",
    ],
  },

  // ---- Batch 2 ------------------------------------------------------------------------------
  "germany-nuclear-exit": {
    batch: 2,
    sources: [
      read({ publisher: "German Federal Government", url: "https://www.bundesregierung.de/breg-de/service/archiv-bundesregierung/ausstieg-aus-der-kernkraft-2135796", role: "primary", type: "statement", headline: "„Der Atomausstieg macht unser Land sicherer“", published: "2023-04-19", on: B2, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/news/2023/4/15/germany-ends-nuclear-energy-era-as-last-reactors-power-down", role: "secondary", type: "news-report", headline: "Germany ends nuclear energy era as last reactors power down", published: "2023-04-15", on: B2, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2023/04/15/1170244609/germany-begins-powering-down-nuclear-plants", role: "secondary", type: "news-report", headline: "Germany begins powering down its last three nuclear plants", published: "2023-04-15", on: B2, method: "http" }),
    ],
    notes: [
      "The government's article is in German; it names Emsland, Isar 2 and Neckarwestheim 2 and the 15 April shutdown. Its English page is about the earlier extension, not the shutdown, so it is not used.",
      "Two English pages of the Federal Office for the Safety of Nuclear Waste Management (base.bund.de) now return 'page not found', and a third timed out; not used.",
    ],
  },
  "ipcc-ar6-synthesis": {
    batch: 2,
    sources: [
      read({ publisher: "Intergovernmental Panel on Climate Change", url: "https://www.ipcc.ch/2023/03/20/press-release-ar6-synthesis-report/", role: "primary", type: "press-release", headline: "Urgent climate action can secure a liveable future for all", published: "2023-03-20", on: B2, method: "browser" }),
      read({ publisher: "Radio Free Asia", url: "https://www.rfa.org/english/news/environment/ipcc-03202023122740.html", role: "secondary", type: "news-report", headline: "UN report issues stern ‘final’ warning on climate change inaction", published: "2023-03-20", author: "Subel Rai Bhandari", on: B2, method: "http" }),
      read({ publisher: "Carbon Brief", url: "https://www.carbonbrief.org/qa-ipcc-wraps-up-its-most-in-depth-assessment-of-climate-change", role: "secondary", type: "news-report", headline: "Q&A: IPCC wraps up its most in-depth assessment of climate change", published: "2023-03-23", on: B2, method: "http" }),
    ],
    notes: ["ipcc.ch shows a security check to scripts; the press release was read in a browser, where it opened normally."],
  },
  "chatgpt-release": {
    batch: 2,
    sources: [
      read({ publisher: "OpenAI", url: "https://openai.com/index/chatgpt/", role: "primary", type: "press-release", headline: "Introducing ChatGPT", published: "2022-11-30", on: B2, method: "http" }),
      read({ publisher: "Fortune", url: "https://fortune.com/2022/12/09/ai-chatbot-chatgpt-could-disrupt-google-search-engines-business/", role: "secondary", type: "news-report", headline: "ChatGPT gained 1 million users in under a week. Here’s why the AI chatbot is primed to disrupt search as we know it", published: "2022-12-09", author: "Steve Mollman", on: B2, method: "browser" }),
    ],
  },
  "chips-act": {
    batch: 2,
    sources: [
      read({ publisher: "The White House", url: "https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2022/08/09/fact-sheet-chips-and-science-act-will-lower-costs-create-jobs-strengthen-supply-chains-and-counter-china/", role: "primary", type: "statement", headline: "FACT SHEET: CHIPS and Science Act Will Lower Costs, Create Jobs, Strengthen Supply Chains, and Counter China", published: "2022-08-09", on: B2, method: "http" }),
      read({ publisher: "TechCrunch", url: "https://techcrunch.com/2022/08/09/biden-signs-chips-bill-in-bid-to-supercharge-us-semiconductor-production/", role: "secondary", type: "news-report", headline: "Biden signs CHIPS bill in bid to supercharge US semiconductor production", published: "2022-08-09", author: "Brian Heater", on: B2, method: "http" }),
    ],
    notes: ["The fact sheet's original whitehouse.gov address now returns 404; the same page is read at the archived White House site."],
  },
  "webb-first-images": {
    batch: 2,
    sources: [
      read({ publisher: "NASA", url: "https://www.nasa.gov/news-release/nasa-reveals-webb-telescopes-first-images-of-unseen-universe/", role: "primary", type: "press-release", headline: "NASA Reveals Webb Telescope’s First Images of Unseen Universe", published: "2022-07-12", on: B2, method: "http" }),
      read({ publisher: "European Space Agency", url: "https://www.esa.int/articles/about-us/directorates/science/webb/first-images-from-webb-telescope-reveal-unseen-universe", role: "primary", type: "press-release", headline: "First images from Webb telescope reveal unseen Universe", published: "2022-07-12", on: B2, method: "http" }),
      read({ publisher: "TechCrunch", url: "https://techcrunch.com/2022/07/12/what-the-james-webb-space-telescopes-first-images-tell-us-about-the-universe/", role: "secondary", type: "news-report", headline: "What the James Webb Space Telescope’s first images tell us about the universe", published: "2022-07-12", author: "Aria Alamalhodaei", on: B2, method: "http" }),
    ],
    background: ["https://science.nasa.gov/mission/webb/"],
    notes: ["NASA's Webb mission page describes the telescope, not the release of its first images, so it moved to background reading."],
  },
  "russia-invades-ukraine": {
    batch: 2,
    sources: [
      read({ publisher: "United Nations", url: "https://news.un.org/en/story/2022/02/1112662", role: "primary", type: "news-report", headline: "Ukraine Crisis: Protecting civilians ‘Priority Number One’; Guterres releases $20M for humanitarian support", published: "2022-02-24", on: B2, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/news/2022/2/24/russia-putin-shatters-peace-europe-ukraine-invasion", role: "secondary", type: "news-report", headline: "Putin shatters peace in Europe as Russia invades Ukraine", published: "2022-02-24", on: B2, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2022/02/24/1082749357/russian-military-forces-and-russian-backed-separatists-strike-targets-in-ukraine", role: "secondary", type: "news-report", headline: "Russian military forces and Russian-backed separatists strike targets in Ukraine", published: "2022-02-24", author: "A Martínez", on: B2, method: "http" }),
    ],
    notes: [
      "The primary source is the UN's own report of the Secretary-General's response on the day; no statement from the Russian or Ukrainian governments was read.",
      "The UN press release SG/SM/21158 could not be parsed by the script and is not used.",
    ],
  },
  "webb-launch": {
    batch: 2,
    sources: [
      read({ publisher: "NASA", url: "https://science.nasa.gov/missions/webb/nasas-webb-telescope-launches-to-see-first-galaxies-distant-worlds/", role: "primary", type: "press-release", headline: "NASA’s Webb Telescope Launches to See First Galaxies, Distant Worlds", published: "2021-12-25", on: B2, method: "http" }),
      read({ publisher: "Space.com", url: "https://www.space.com/james-webb-space-telescope-launch-nasa-reaction", role: "secondary", type: "news-report", headline: "'It's truly Christmas': James Webb Space Telescope's yuletide launch has NASA overjoyed", published: "2021-12-25", author: "Tereza Pultarova", on: B2, method: "http" }),
    ],
    background: ["https://science.nasa.gov/mission/webb/"],
    notes: ["NASA's Webb mission page describes the telescope, not the launch, so it moved to background reading."],
  },
  "ports-backlog-2021": {
    batch: 2,
    sources: [
      read({ publisher: "FreightWaves", url: "https://www.freightwaves.com/news/record-shattered-61-container-ships-stuck-waiting-off-california", role: "secondary", type: "news-report", headline: "Record shattered: 73 container ships stuck waiting off California", published: "2021-09-16", author: "Greg Miller", on: B2, method: "http" }),
      read({ publisher: "Marketplace", url: "https://www.marketplace.org/story/2021/09/17/floating-traffic-jam-at-california-ports-sets-record", role: "secondary", type: "news-report", headline: "Floating traffic jam at California ports sets record", published: "2021-09-17", author: "Caroline Champlin", on: B2, method: "browser" }),
    ],
    notes: [
      "No primary source: the Port of Los Angeles's September 2021 release (read in a browser) reports record cargo volumes but not ships waiting at anchor, so it does not support this story and is not used.",
      "The FreightWaves page was updated after first publication; its headline gives the later count of 73 ships.",
      "S&P Global's report blocked automated requests (403) and is not used.",
    ],
  },
  "crew-dragon-demo2": {
    batch: 2,
    sources: [
      read({ publisher: "NASA", url: "https://www.nasa.gov/news-release/nasa-astronauts-launch-from-america-in-historic-test-flight-of-spacex-crew-dragon/", role: "primary", type: "press-release", headline: "NASA Astronauts Launch from America in Historic Test Flight of SpaceX Crew Dragon", published: "2020-05-30", on: B2, method: "http" }),
      read({ publisher: "CBS News", url: "https://www.cbsnews.com/news/spacex-nasa-launch-successful/", role: "secondary", type: "news-report", headline: "SpaceX launches two NASA astronauts on historic mission", published: "2020-05-30", author: "William Harwood", on: B2, method: "http" }),
    ],
    notes: ["NASA's Commercial Crew blog post on the launch now redirects to NASA's blog index and is not used."],
  },
  "africa-wild-polio-free": {
    batch: 2,
    sources: [
      read({ publisher: "World Health Organization", url: "https://www.afro.who.int/news/africa-eradicates-wild-poliovirus", role: "primary", type: "press-release", headline: "Africa eradicates wild poliovirus", published: "2020-08-25", on: B2, method: "http" }),
      read({ publisher: "World Health Organization", url: "https://www.who.int/news/item/25-08-2020-global-polio-eradication-initiative-applauds-who-african-region-for-wild-polio-free-certification", role: "primary", type: "press-release", headline: "Global polio eradication initiative applauds WHO African region for wild polio-free certification", published: "2020-08-25", on: B2, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/sections/goatsandsoda/2020/08/25/905884740/africa-declares-wild-polio-is-wiped-out-yet-it-persists-in-vaccine-derived-cases", role: "secondary", type: "news-report", headline: "Africa Declares Wild Polio Is Wiped Out — Yet It Persists In Vaccine-Derived Cases", published: "2020-08-25", author: "Maria Godoy", on: B2, method: "http" }),
    ],
  },

  // ---- Batch 3 ------------------------------------------------------------------------------
  "covid-pandemic": {
    batch: 3,
    sources: [
      read({ publisher: "World Health Organization", url: "https://www.who.int/news-room/speeches/item/who-director-general-s-opening-remarks-at-the-media-briefing-on-covid-19---11-march-2020", role: "primary", type: "statement", headline: "WHO Director-General's opening remarks at the media briefing on COVID-19 - 11 March 2020", published: "2020-03-11", on: B3, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/sections/goatsandsoda/2020/03/11/814474930/coronavirus-covid-19-is-now-officially-a-pandemic-who-says", role: "secondary", type: "news-report", headline: "Coronavirus: COVID-19 Is Now Officially A Pandemic, WHO Says", published: "2020-03-11", author: "Bill Chappell", on: B3, method: "http" }),
    ],
    background: ["https://www.who.int/emergencies/diseases/novel-coronavirus-2019"],
    notes: ["WHO's COVID-19 topic page is a general page, so it moved to background reading."],
  },
  "sycamore-2019": {
    batch: 3,
    sources: [
      read({ publisher: "Nature", url: "https://www.nature.com/articles/s41586-019-1666-5", role: "primary", type: "research-paper", headline: "Quantum supremacy using a programmable superconducting processor", published: "2019-10-23", on: B3, method: "browser" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2019/10/23/772710977/google-claims-to-achieve-quantum-supremacy-ibm-pushes-back", role: "secondary", type: "news-report", headline: "Google Claims To Achieve Quantum Supremacy — IBM Pushes Back", published: "2019-10-23", author: "Paolo Zialcita", on: B3, method: "http" }),
    ],
    notes: ["The Nature paper has a long list of authors, so none is recorded here; the paper's page lists them all."],
  },
  "climate-strike-2019": {
    batch: 3,
    sources: [
      read({ publisher: "The Christian Science Monitor", url: "https://www.csmonitor.com/World/2019/0315/Global-students-strike-demands-action-on-climate-change", role: "secondary", type: "news-report", headline: "Global students' strike demands action on climate change", published: "2019-03-15", on: B3, method: "http" }),
      read({ publisher: "PBS News", url: "https://www.pbs.org/newshour/world/photos-students-around-the-world-go-on-strike-for-climate-change", role: "secondary", type: "news-report", headline: "Photos: Students around the world go on 'strike' for climate change", published: "2019-03-15", on: B3, method: "http" }),
    ],
    notes: ["No primary source: a press release from the campaign group 350.org was read, but it supported the strike rather than being shown to organise it, so it is not used."],
  },
  "thai-election-2019": {
    batch: 3,
    sources: [
      read({ publisher: "Bloomberg", url: "https://www.bloomberg.com/news/articles/2019-03-24/thailand-holds-its-first-general-election-since-coup-in-2014", role: "secondary", type: "news-report", headline: "Thailand Holds Its First General Election Since 2014 Coup", published: "2019-03-24", author: "Randy Thanthong-Knight", on: B3, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2019/03/28/707657215/preliminary-thai-election-results-are-in-but-concerns-about-accuracy-persist", role: "secondary", type: "news-report", headline: "Preliminary Thai Election Results Are In, But Concerns About Accuracy Persist", published: "2019-03-28", author: "Laurel Wamsley", on: B3, method: "http" }),
    ],
    notes: [
      "Summary corrected: it said 'nearly eight years of military-led government'. NPR reports the first election in eight years, the last five under the post-coup government; Bloomberg says 'nearly five years under a military government'.",
      "No primary source was found.",
    ],
  },
  "hurricane-florence": {
    batch: 3,
    sources: [
      read({ publisher: "US National Weather Service", url: "https://www.weather.gov/ilm/HurricaneFlorence", role: "primary", type: "official-page", headline: "Hurricane Florence: September 14, 2018", published: "2018-11-27", author: "Tim Armstrong", on: B3, method: "http" }),
      read({ publisher: "NPR", url: "https://www.npr.org/2018/09/14/647767424/hurricane-florence-is-making-landfall-in-n-c-as-category-1-storm-grinds-ashore", role: "secondary", type: "news-report", headline: "Tropical Storm Florence, 'An Uninvited Brute,' Brings Floods, And At Least 5 Deaths", published: "2018-09-14", author: "Bill Chappell", on: B3, method: "http" }),
    ],
    notes: ["The Weather Service page prints its creation date (27 November 2018), which is the date recorded."],
  },
  "womens-march-2018": {
    batch: 3,
    sources: [
      read({ publisher: "NPR", url: "https://www.npr.org/sections/thetwo-way/2018/01/20/579360417/still-pretty-damn-mad-protesters-unite-in-second-annual-women-s-march", role: "secondary", type: "news-report", headline: "Still 'Pretty Damn Mad' Protesters Unite In Second Annual Women's March", published: "2018-01-20", author: "Amy Held", on: B3, method: "http" }),
      read({ publisher: "Boston.com", url: "https://www.boston.com/news/politics/2018/01/20/across-the-globe-rallies-against-trump-sexual-misconduct/", role: "secondary", type: "news-report", headline: "US marches for women’s rights slam Trump, encourage voting", published: "2018-01-20", author: "Verena Dobnik and Tamara Lush", on: B3, method: "http" }),
    ],
    notes: ["No primary source was looked up from the organisers. The Boston.com page carries an Associated Press report."],
  },
  "g20-hamburg-2017": {
    batch: 3,
    sources: [
      read({ publisher: "South African Government", url: "https://www.gov.za/speeches/g20-summit-leaders-declaration-8-jul-2017-0000", role: "primary", type: "official-document", headline: "G20 Summit leaders' declaration", published: "2017-07-08", on: B3, method: "browser" }),
      read({ publisher: "German Federal Government", url: "https://www.bundesregierung.de/breg-en/service/archive/archive/together-we-can-achieve-more-426582", role: "primary", type: "official-page", headline: "Together we can achieve more", published: "2017-07-08", on: B3, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/economy/2017/7/8/merkel-trumps-climate-change-stance-regrettable", role: "secondary", type: "news-report", headline: "Merkel: Trump’s climate change stance ‘regrettable’", published: "2017-07-08", on: B3, method: "http" }),
    ],
    notes: ["The leaders' declaration is read on the website of South Africa, a G20 member, which publishes its text."],
  },
  "india-gst": {
    batch: 3,
    sources: [
      read({ publisher: "Press Information Bureau", url: "https://pib.gov.in/PressReleasePage.aspx?PRID=1494290", role: "primary", type: "press-release", headline: "India ushers in GST amid historic midnight session of Parliament", published: "2017-06-30", on: B3, method: "http" }),
      read({ publisher: "Business Standard", url: "https://www.business-standard.com/article/pti-stories/gst-comes-into-force-after-17-years-of-debate-117070100066_1.html", role: "secondary", type: "news-report", headline: "GST comes into force after 17 years of debate", published: "2017-07-01", on: B3, method: "http" }),
    ],
    notes: ["The government release is stamped 30 June 2017, 11:58 PM: it was posted two minutes before the tax took effect at midnight."],
  },
  "yoga-unesco": {
    batch: 3,
    sources: [
      read({ publisher: "Scroll.in", url: "https://scroll.in/latest/823071/", role: "secondary", type: "news-report", headline: "Yoga makes it to Unesco's intangible cultural heritage list", published: "2016-12-01", on: B3, method: "http" }),
      read({ publisher: "The Jakarta Post", url: "https://www.thejakartapost.com/life/2016/12/05/yoga-joins-unescos-list-of-world-treasures", role: "secondary", type: "news-report", headline: "Yoga joins UNESCO's list of world treasures", published: "2016-12-05", on: B3, method: "http" }),
    ],
    notes: ["No primary source could be read: UNESCO's heritage site (ich.unesco.org) closed the connection to both the script and the browser, so its decision and list pages are not used."],
  },
  "paris-agreement-in-force": {
    batch: 3,
    sources: [
      read({ publisher: "United Nations", url: "https://www.un.org/sustainabledevelopment/blog/2016/11/un-calls-for-strong-climate-action-as-paris-agreement-enters-into-force/", role: "primary", type: "press-release", headline: "UN calls for strong climate action as Paris Agreement enters into force", published: "2016-11-04", on: B3, method: "http" }),
      read({ publisher: "UNFCCC", url: "https://unfccc.int/news/paris-agreement-enters-into-force-celebration-and-reality-check", role: "primary", type: "statement", headline: "Paris Agreement Enters into Force – Celebration and Reality Check", published: "2016-11-04", author: "Patricia Espinosa and Salaheddine Mezouar", on: B3, method: "browser" }),
      read({ publisher: "Eos", url: "https://eos.org/articles/landmark-paris-climate-accord-comes-into-force", role: "secondary", type: "news-report", headline: "Landmark Paris Climate Accord Comes into Force", published: "2016-11-04", author: "Randy Showstack", on: B3, method: "http" }),
    ],
    background: ["https://unfccc.int/process-and-meetings/the-paris-agreement"],
    notes: ["UNFCCC's general page on the agreement does not report this event, so it moved to background reading."],
  },
  "mosul-offensive": {
    batch: 4,
    sources: [
      read({ publisher: "Operation Inherent Resolve", url: "https://www.inherentresolve.mil/NEWSROOM/News-Releases/Article/975360/coalition-supports-isf-mosul-offensive/", role: "primary", type: "press-release", headline: "Coalition supports ISF Mosul offensive", published: "2016-10-17", on: B4, method: "http" }),
      read({ publisher: "United Nations", url: "https://news.un.org/en/story/2017/01/549402-iraq-thousands-displaced-mosul-desperate-need-life-saving-aid-un-agency-reports", role: "secondary", type: "news-report", headline: "Iraq: Thousands displaced from Mosul in ‘desperate’ need of life-saving aid, UN agency reports", published: "2017-01-13", on: B4, method: "http" }),
      read({ publisher: "MPR News", url: "https://www.mprnews.org/story/2016/10/17/military-push-drive-isis-from-mosul", role: "secondary", type: "news-report", headline: "Iraqi forces launch military push to drive ISIS from Mosul", published: "2016-10-17", on: B4, method: "http" }),
    ],
    notes: [
      "The MPR News page carries an Associated Press report.",
      "NPR's report is dated 16 October (US time), the day before the event date in Iraq, so it is not used.",
      "The UN report of January 2017 supports the length of the operation and the displacement.",
    ],
  },
  "panama-papers": {
    batch: 4,
    sources: [
      read({ publisher: "International Consortium of Investigative Journalists", url: "https://www.icij.org/investigations/panama-papers/20160403-panama-papers-global-overview/", role: "primary", type: "news-report", headline: "Giant Leak of Offshore Financial Records Exposes Global Array of Crime and Corruption", published: "2016-04-03", on: B4, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/economy/2016/4/6/panama-papers-huge-leak-alleges-elites-hiding-money", role: "secondary", type: "news-report", headline: "Panama Papers: Huge leak alleges elites hiding money", published: "2016-04-06", on: B4, method: "http" }),
    ],
    notes: [
      "ICIJ is the primary source because it published the investigation that this story reports.",
    ],
  },
  "falcon9-landing": {
    batch: 4,
    sources: [
      read({ publisher: "US Air Force", url: "https://www.af.mil/News/Article-Display/Article/637696/45th-sw-launches-orbcomm-lands-first-stage-booster/", role: "primary", type: "press-release", headline: "45th SW launches ORBCOMM, lands first stage booster", published: "2015-12-22", on: B4, method: "http" }),
      read({ publisher: "Space.com", url: "https://www.space.com/31420-spacex-rocket-landing-success.html", role: "secondary", type: "news-report", headline: "Wow! SpaceX Lands Orbital Rocket Successfully in Historic First", published: "2015-12-22", author: "Mike Wall", on: B4, method: "http" }),
    ],
    notes: [
      "The Air Force's 45th Space Wing supported the launch and landing at Cape Canaveral. No SpaceX page was read.",
    ],
  },
  "paris-agreement-adopted": {
    batch: 4,
    sources: [
      read({ publisher: "UNFCCC", url: "https://unfccc.int/news/finale-cop21", role: "primary", type: "press-release", headline: "Historic Paris Agreement on Climate Change: 195 Nations Set Path to Keep Temperature Rise Well Below 2 Degrees Celsius", published: "2015-12-13", on: B4, method: "browser" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/news/2015/12/12/world-leaders-make-history-with-climate-deal-in-paris/", role: "secondary", type: "news-report", headline: "World leaders make history with climate deal in Paris", published: "2015-12-12", on: B4, method: "http" }),
    ],
    background: ["https://unfccc.int/process-and-meetings/the-paris-agreement"],
    notes: [
      "The UNFCCC page is stamped 13 December 2015; its text is datelined 12 December.",
      "UNFCCC's general page on the agreement moved to background reading, as for the story on its entry into force.",
    ],
  },
  "sdgs-adopted": {
    batch: 4,
    sources: [
      read({ publisher: "United Nations", url: "https://news.un.org/en/story/2015/09/509732", role: "primary", type: "news-report", headline: "UN adopts new Global Goals, charting sustainable development for people and planet by 2030", published: "2015-09-25", on: B4, method: "http" }),
      read({ publisher: "United Nations", url: "https://sdgs.un.org/2030agenda", role: "primary", type: "official-document", headline: "Transforming our world: the 2030 Agenda for Sustainable Development", on: B4, method: "http" }),
      read({ publisher: "The Daily Star", url: "https://www.thedailystar.net/world/world-leaders-adopt-expansive-un-goals-tackle-global-woes-148180", role: "secondary", type: "news-report", headline: "World leaders adopt expansive UN goals to tackle global woes", published: "2015-09-26", on: B4, method: "http" }),
    ],
    notes: [
      "The Daily Star (Bangladesh) page carries a Reuters report.",
      "The text of the 2030 Agenda supports the education goal; its page prints no publication date.",
    ],
  },
  "malala-nobel": {
    batch: 4,
    sources: [
      read({ publisher: "The Nobel Prize", url: "https://www.nobelprize.org/prizes/peace/2014/press-release/", role: "primary", type: "press-release", headline: "The Nobel Peace Prize 2014 - Press release", published: "2014-10-10", on: B4, method: "http" }),
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/news/2014/10/10/malala-and-satyarthi-awarded-nobel-prize", role: "secondary", type: "news-report", headline: "Malala and Satyarthi awarded Nobel Prize", published: "2014-10-10", on: B4, method: "http" }),
      read({ publisher: "PBS News", url: "https://www.pbs.org/newshour/world/childrens-advocates-win-nobel-peace-prize", role: "secondary", type: "news-report", headline: "Children's advocates Malala Yousafzai of Pakistan and Kailash Satyarthi of India win Nobel Peace Prize", published: "2014-10-10", on: B4, method: "http" }),
    ],
    notes: [
      "The Nobel release does not mention her age record; Al Jazeera and PBS News do.",
      "The release's heading is only 'Press release', so the page title is recorded.",
    ],
  },
  "mars-orbiter-mission": {
    batch: 4,
    sources: [
      read({ publisher: "ISRO", url: "https://www.isro.gov.in/MarsOrbiterMissionSpacecraft.html", role: "primary", type: "official-page", headline: "Mars Orbiter Mission", on: B4, method: "http" }),
      read({ publisher: "Physics World", url: "https://physicsworld.com/a/indias-mangalyaan-satellite-successfully-in-orbit-around-mars/", role: "secondary", type: "news-report", headline: "India’s Mangalyaan satellite successfully in orbit around Mars", published: "2014-09-24", author: "Tushna Commissariat", on: B4, method: "http" }),
    ],
    notes: [
      "ISRO's page gives the PSLV launch of 5 November 2013 and the first-attempt success, but no arrival date; Physics World reports the arrival.",
      "The Indian Prime Minister's Office page on the orbit insertion timed out, so it is not used.",
    ],
  },
  "ebola-pheic": {
    batch: 4,
    sources: [
      read({ publisher: "World Health Organization", url: "https://www.who.int/news/item/08-08-2014-statement-on-the-1st-meeting-of-the-ihr-emergency-committee-on-the-2014-ebola-outbreak-in-west-africa", role: "primary", type: "statement", headline: "Statement on the 1st meeting of the IHR Emergency Committee on the 2014 Ebola outbreak in West Africa", published: "2014-08-08", on: B4, method: "http" }),
      read({ publisher: "Scientific American", url: "https://www.scientificamerican.com/article/ebola-declared-a-public-health-emergency/", role: "secondary", type: "news-report", headline: "Ebola Declared a Public Health Emergency", published: "2014-08-08", author: "Erika Check Hayden", on: B4, method: "http" }),
    ],
    notes: [
      "Scientific American republished this report from Nature magazine.",
    ],
  },
  "world-cup-2014-final": {
    batch: 4,
    sources: [
      read({ publisher: "Al Jazeera", url: "https://www.aljazeera.com/sports/2014/7/14/germany-crowned-world-champions", role: "secondary", type: "news-report", headline: "Germany crowned world champions", published: "2014-07-14", on: B4, method: "http" }),
      read({ publisher: "Sky Sports", url: "https://www.skysports.com/football/news/9381365/world-cup-final-mario-gotze-scores-in-extra-time-as-germany-beat-argentina-1-0", role: "secondary", type: "news-report", headline: "World Cup final: Mario Gotze scores in extra-time as Germany beat Argentina 1-0", published: "2014-07-14", on: B4, method: "http" }),
    ],
    notes: [
      "No primary source was found: the search returned no FIFA page.",
    ],
  },
  "higgs-announcement": {
    batch: 4,
    sources: [
      read({ publisher: "CERN", url: "https://home.cern/cern-experiments-observe-particle-consistent-with-long-sought-higgs-boson/", role: "primary", type: "press-release", headline: "CERN experiments observe particle consistent with long-sought Higgs boson", published: "2012-07-04", on: B4, method: "http" }),
      read({ publisher: "American Institute of Physics", url: "https://www.aip.org/inside-science/physicists-detect-new-heavy-particle", role: "secondary", type: "news-report", headline: "Physicists Detect New Heavy Particle", published: "2012-07-04", author: "Virat Markandeya", on: B4, method: "http" }),
    ],
    background: ["https://home.cern/science/physics/higgs-boson"],
    notes: [
      "CERN's general page on the Higgs boson moved to background reading.",
      "The second report is from Inside Science, the American Institute of Physics' news service.",
    ],
  },
};

/** A story's sources after the audit: audited sources first, then the earlier links as background. */
export function auditedSources(id: string, earlier: SourceLink[]): SourceLink[] {
  const entry = SOURCE_AUDIT[id];
  if (!entry) return earlier;
  const urls = new Set(entry.sources.map((l) => l.url));
  const moved = new Set(entry.background ?? []);
  const rest = earlier
    .filter((l) => !urls.has(l.url))
    .map((l): SourceLink => (moved.has(l.url) ? { ...l, role: "background", sourceType: l.sourceType ?? "official-page" } : l));
  for (const u of moved) if (!earlier.some((l) => l.url === u)) throw new Error(`${id}: ${u} is not one of its earlier links`);
  return [...entry.sources, ...rest];
}
