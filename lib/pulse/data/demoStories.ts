import type { DatePrecision, FuzzyDate, PulseEvent, SourceLink, Story } from "../types";
import { STORY_ORGANISATIONS } from "./organisations.ts";
import { STORY_PLACES } from "./places.ts";
import { publisherByName } from "./publishers.ts";
import { auditedSources } from "./sourceAudit.ts";
import { STORY_CATEGORIES, subRef } from "./storyCategories.ts";

/**
 * DEMONSTRATION DATA — not live news.
 * Every entry is a real, documented past event with its real date (only as precise as is known)
 * and links to reference or official pages that were checked to exist (2026-12-16; their headlines
 * have not been read yet, so they stay unverified). Summaries are short and
 * written for World Pulse; no article text is copied. Photos come from the approved, credited set;
 * `illustrative: true` marks a photo that is related but not of that exact moment.
 * Replace with records from the FastAPI news API (fed by n8n) once ingestion exists.
 */

/** Background reading only: never shown as an original source. */
const wiki = (title: string): SourceLink => ({
  publisher: "Wikipedia",
  url: `https://en.wikipedia.org/wiki/${encodeURI(title)}`,
  kind: "reference",
  publisherType: "reference",
  role: "background",
  sourceType: "reference",
  verification: "unverified",
});
/**
 * An official page, filed as the primary source. Its headline, date and author are left empty and
 * it stays unverified until the page has been opened and read (the source audit).
 */
const official = (publisher: string, url: string): SourceLink => ({
  publisher,
  url,
  kind: "official",
  publisherType: publisherByName(publisher)?.type,
  role: "primary",
  verification: "unverified",
});

function d(value: string): FuzzyDate {
  const precision: DatePrecision = value.length === 4 ? "year" : value.length === 7 ? "month" : "day";
  return { value, precision };
}

const img = (n: string, illustrative = false) => ({ id: n, illustrative });

type RawStory = Omit<Story, "category" | "secondary" | "subcategories" | "places" | "organisations">;

const RAW_STORIES: RawStory[] = [
  // ---- 2023–2025 ------------------------------------------------------------------------------
  {
    id: "nato-hague-2025", headline: "NATO leaders meet in The Hague and set a new defence spending goal",
    summary: "At their 2025 summit in the Netherlands, allied leaders agreed to raise defence and security-related spending toward 5% of GDP by 2035.",
    countries: ["NL"], date: d("2025-06-24"), endDate: d("2025-06-25"),
    sources: [wiki("2025_The_Hague_NATO_summit")], topics: ["NATO", "Defence spending", "Summits"],
    image: img("05-nato-summit-2025-54611755854"), significance: 4, impact: 4,
  },
  {
    id: "cannes-2025-panahi", headline: "Jafar Panahi wins the Palme d'Or at Cannes",
    summary: "The Iranian director's film It Was Just an Accident took the top prize at the 78th Cannes Film Festival.",
    countries: ["FR"], date: d("2025-05-24"),
    sources: [wiki("2025_Cannes_Film_Festival")], topics: ["Film", "Cannes", "Awards"],
    image: img("38-jafar-panahi-on-cannes-film-festival-red-carpet-", true), significance: 3, impact: 2,
  },
  {
    id: "kumbh-2025", headline: "Maha Kumbh Mela gathers vast crowds in Prayagraj",
    summary: "The six-week Hindu festival at the confluence of the Ganges and Yamuna drew pilgrims in numbers counted among the largest human gatherings on record.",
    countries: ["IN"], date: d("2025-01-13"), endDate: d("2025-02-26"),
    sources: [wiki("2025_Prayag_Maha_Kumbh")], topics: ["Festivals", "Religion", "India"],
    image: img("39-crowd-and-motorcycles-on-maha-kumbh-mela-2025-gr"), significance: 3, impact: 2,
  },
  {
    id: "eu-ai-act", headline: "EU Artificial Intelligence Act enters into force",
    summary: "The first broad law regulating AI by risk level took effect across the European Union, with obligations phased in over the following years.",
    countries: ["EU"], date: d("2024-08-01"),
    sources: [wiki("Artificial_Intelligence_Act")],
    topics: ["Artificial intelligence", "Regulation", "European Union"],
    image: img("17-045-mnactec-terrassa-exposici-temporal-robots-mb", true), significance: 4, impact: 4,
  },
  {
    id: "paris-2024-opening", headline: "Paris opens the 2024 Olympic Games along the Seine",
    summary: "For the first time, a Summer Olympics opening ceremony was held outside a stadium, with athletes travelling by boat through the city.",
    countries: ["FR"], date: d("2024-07-26"),
    sources: [wiki("2024_Summer_Olympics_opening_ceremony")], topics: ["Olympics", "Paris"], significance: 3, impact: 2,
  },
  {
    id: "eu-election-2024", headline: "Europeans vote for a new European Parliament",
    summary: "Voters in the 27 member states elected 720 members of the European Parliament over four days of voting.",
    countries: ["EU"], date: d("2024-06-06"), endDate: d("2024-06-09"),
    sources: [wiki("2024_European_Parliament_election")], topics: ["Elections", "European Union"],
    image: img("02-european-parliament-strasbourg-hemicycle-diliff", true), significance: 4, impact: 3,
  },
  {
    id: "c3s-2023-warmest", headline: "2023 confirmed as the warmest year on record",
    summary: "The Copernicus Climate Change Service reported that 2023 was the warmest calendar year in its global temperature records.",
    countries: ["EU"], date: d("2024-01-09"),
    sources: [official("Copernicus Climate Change Service", "https://climate.copernicus.eu/global-climate-highlights-2023")],
    topics: ["Climate", "Temperature records"], image: img("30-lick-fire-on-the-umatilla-national-forest-burnin", true),
    significance: 4, impact: 5,
  },
  {
    id: "cwc-2023-final", headline: "Australia beat India to win the Cricket World Cup",
    summary: "Australia won their sixth men's Cricket World Cup title in the final in Ahmedabad.",
    countries: ["IN", "AU"], date: d("2023-11-19"),
    sources: [wiki("2023_Cricket_World_Cup_final")], topics: ["Cricket", "World Cup"],
    image: img("37-arun-jaitley-stadium-2023", true), significance: 3, impact: 2,
  },
  {
    id: "chandrayaan-3", headline: "Chandrayaan-3 lands near the Moon's south pole",
    summary: "India became the fourth country to soft-land on the Moon and the first to do so near the lunar south pole.",
    countries: ["IN"], date: d("2023-08-23"),
    sources: [wiki("Chandrayaan-3"), official("ISRO", "https://www.isro.gov.in/Chandrayaan3_Details.html")],
    topics: ["Moon", "ISRO", "India"], significance: 4, impact: 3, eventId: "india-planetary",
  },
  {
    id: "who-covid-emergency-ends", headline: "WHO ends the COVID-19 global health emergency",
    summary: "The World Health Organization said COVID-19 no longer constituted a public health emergency of international concern, while stressing it remained a threat.",
    countries: ["CH"], date: d("2023-05-05"),
    sources: [wiki("COVID-19_pandemic"), official("World Health Organization", "https://www.who.int/emergencies/diseases/novel-coronavirus-2019")],
    topics: ["COVID-19", "WHO", "Public health"], significance: 4, impact: 4, eventId: "covid-19",
  },
  {
    id: "germany-nuclear-exit", headline: "Germany switches off its last nuclear power plants",
    summary: "The final three reactors were taken off the grid, completing the country's phase-out of nuclear power.",
    countries: ["DE"], date: d("2023-04-15"),
    sources: [wiki("Nuclear_power_in_Germany")], topics: ["Nuclear power", "Energy transition"], significance: 3, impact: 3,
  },
  {
    id: "ipcc-ar6-synthesis", headline: "IPCC publishes its Sixth Assessment synthesis report",
    summary: "The UN climate science panel summarised eight years of assessment work on the causes, impacts and options for limiting climate change.",
    countries: ["CH"], date: d("2023-03-20"),
    sources: [wiki("IPCC_Sixth_Assessment_Report")],
    topics: ["Climate", "IPCC", "Science"], image: img("34-hubbard-glacier-calving-alaska-12027161386", true),
    significance: 4, impact: 5,
  },
  // ---- 2020–2022 ------------------------------------------------------------------------------
  {
    id: "chatgpt-release", headline: "ChatGPT is released to the public",
    summary: "OpenAI opened its conversational AI system as a free research preview, and it became one of the fastest-adopted consumer applications.",
    countries: ["US"], date: d("2022-11-30"),
    sources: [wiki("ChatGPT")], topics: ["Artificial intelligence", "Chatbots"],
    image: img("15-datacenter-server-racks-22370909788", true), significance: 4, impact: 4,
  },
  {
    id: "chips-act", headline: "US CHIPS and Science Act signed into law",
    summary: "The law set aside funding to expand semiconductor manufacturing and research in the United States.",
    countries: ["US"], date: d("2022-08-09"),
    sources: [wiki("CHIPS_and_Science_Act")], topics: ["Semiconductors", "Industrial policy"],
    image: img("18-4th-generation-intel-core-processor-wafer-black", true), significance: 3, impact: 3,
  },
  {
    id: "webb-first-images", headline: "Webb telescope's first full-colour images are released",
    summary: "NASA and its partners published the James Webb Space Telescope's first science images, including a deep field of distant galaxies.",
    countries: ["US"], date: d("2022-07-12"),
    sources: [wiki("James_Webb_Space_Telescope"), official("NASA", "https://science.nasa.gov/mission/webb/")],
    topics: ["James Webb", "Astronomy", "NASA"], image: img("23-james-webb-primary-mirror", true),
    significance: 4, impact: 3, eventId: "jwst",
  },
  {
    id: "russia-invades-ukraine", headline: "Russia launches a full-scale invasion of Ukraine",
    summary: "Russian forces attacked Ukraine from several directions, beginning the largest war in Europe since the Second World War.",
    countries: ["UA", "RU"], date: d("2022-02-24"),
    sources: [wiki("Russian_invasion_of_Ukraine")], topics: ["War", "Ukraine", "Russia"],
    image: img("08-destroyed-apartment-building-40a-buchmy-street-k", true), significance: 5, impact: 5,
  },
  {
    id: "webb-launch", headline: "James Webb Space Telescope launches",
    summary: "The largest space telescope yet built lifted off on an Ariane 5 rocket from French Guiana on its way to a point 1.5 million km from Earth.",
    countries: ["US", "FR"], date: d("2021-12-25"),
    sources: [wiki("James_Webb_Space_Telescope"), official("NASA", "https://science.nasa.gov/mission/webb/")],
    topics: ["James Webb", "Astronomy", "NASA"], image: img("23-james-webb-primary-mirror", true),
    significance: 4, impact: 3, eventId: "jwst",
  },
  {
    id: "ports-backlog-2021", headline: "Container ships queue off US ports as global supply chains strain",
    summary: "Record numbers of ships waited to unload at Los Angeles and Long Beach amid pandemic-era demand and shortages.",
    countries: ["US"], date: d("2021-09"),
    sources: [wiki("2021–2023_global_supply_chain_crisis")], topics: ["Supply chains", "Shipping"],
    image: img("13-container-ship-nyk-themis-at-the-port-of-los-ang"), significance: 3, impact: 4,
  },
  {
    id: "crew-dragon-demo2", headline: "SpaceX flies astronauts to orbit for the first time",
    summary: "The Crew Dragon Demo-2 mission carried two NASA astronauts to the International Space Station, the first crewed orbital launch from the US since 2011.",
    countries: ["US"], date: d("2020-05-30"),
    sources: [wiki("Crew_Dragon_Demo-2")], topics: ["SpaceX", "ISS", "Human spaceflight"],
    image: img("21-falcon-9-preparing-to-launch-crs-5-dragon-iss-tr", true), significance: 3, impact: 3, eventId: "shuttle-era",
  },
  {
    id: "africa-wild-polio-free", headline: "Africa certified free of wild poliovirus",
    summary: "An independent commission certified the WHO African Region free of wild poliovirus after four years without a case.",
    countries: ["NG"], date: d("2020-08-25"),
    sources: [wiki("Polio_eradication")], topics: ["Polio", "Vaccination", "WHO"],
    image: img("27-polio-vaccination-egypt-16868521330", true), significance: 4, impact: 4,
  },
  {
    id: "covid-pandemic", headline: "WHO characterises COVID-19 as a pandemic",
    summary: "The World Health Organization described the spread of the new coronavirus as a pandemic as cases rose across many countries.",
    countries: ["CH"], date: d("2020-03-11"),
    sources: [wiki("COVID-19_pandemic"), official("World Health Organization", "https://www.who.int/emergencies/diseases/novel-coronavirus-2019")],
    topics: ["COVID-19", "WHO", "Public health"], image: img("26-u-s-navy-doctors-nurses-and-corpsmen-treat-patie", true),
    significance: 5, impact: 5, eventId: "covid-19",
  },
  // ---- 2014–2019 ------------------------------------------------------------------------------
  {
    id: "sycamore-2019", headline: "Google reports a quantum supremacy experiment",
    summary: "A paper in Nature described a 53-qubit processor completing a sampling task the team said would take a classical supercomputer far longer; the claim was disputed by others.",
    countries: ["US"], date: d("2019-10-23"),
    sources: [wiki("Sycamore_processor")], topics: ["Quantum computing"],
    image: img("19-full-wafer-of-intel-quantum-computers", true), significance: 3, impact: 2,
  },
  {
    id: "climate-strike-2019", headline: "Students around the world strike for climate action",
    summary: "School students in many countries walked out of classes to demand stronger action on climate change.",
    countries: ["US", "DE", "AU"], date: d("2019-03-15"),
    sources: [wiki("School_strike_for_climate")], topics: ["Climate", "Protests", "Youth"],
    image: img("33-san-francisco-youth-climate-strike-march-15-2019"), significance: 3, impact: 3,
  },
  {
    id: "thai-election-2019", headline: "Thailand holds its first general election since the 2014 coup",
    summary: "Voters went to the polls for the first time in eight years, after nearly five years of military-led government.",
    countries: ["TH"], date: d("2019-03-24"),
    sources: [wiki("2019_Thai_general_election")], topics: ["Elections", "Thailand"],
    image: img("04-2019-thai-election-polling-station-img-8248e"), significance: 3, impact: 2,
  },
  {
    id: "hurricane-florence", headline: "Hurricane Florence makes landfall in North Carolina",
    summary: "The slow-moving storm brought extreme rainfall and flooding to the Carolinas.",
    countries: ["US"], date: d("2018-09-14"),
    sources: [wiki("Hurricane_Florence")], topics: ["Hurricanes", "Flooding"],
    image: img("32-staring-down-hurricane-florence"), significance: 3, impact: 3,
  },
  {
    id: "womens-march-2018", headline: "Women's March returns to cities around the world",
    summary: "Marchers rallied in the United States and elsewhere a year after the first Women's March.",
    countries: ["US"], date: d("2018-01-20"),
    sources: [wiki("2018_Women's_March")], topics: ["Protests", "Women's rights"],
    image: img("43-2018-new-york-city-women-s-march-28040481609"), significance: 2, impact: 2,
  },
  {
    id: "g20-hamburg-2017", headline: "G20 leaders meet in Hamburg",
    summary: "Leaders of the world's major economies met in Germany for two days of talks on trade, climate and development.",
    countries: ["DE"], date: d("2017-07-07"), endDate: d("2017-07-08"),
    sources: [wiki("2017_G20_Hamburg_summit")], topics: ["G20", "Summits", "Trade"],
    image: img("01-2017-g20-hamburg-summit-leaders-group-photo"), significance: 3, impact: 3,
  },
  {
    id: "india-gst", headline: "India rolls out the Goods and Services Tax",
    summary: "A single national indirect tax replaced a range of central and state levies across India.",
    countries: ["IN"], date: d("2017-07-01"),
    sources: [wiki("Goods_and_Services_Tax_(India)")], topics: ["Tax", "India", "Economy"],
    image: img("14-bse-building-at-dalal-street", true), significance: 3, impact: 3,
  },
  {
    id: "yoga-unesco", headline: "UNESCO inscribes yoga on its intangible heritage list",
    summary: "Yoga was added to UNESCO's Representative List of the Intangible Cultural Heritage of Humanity.",
    countries: ["IN"], date: d("2016-12-01"),
    sources: [wiki("Yoga")], topics: ["Heritage", "Wellbeing"], significance: 2, impact: 1,
  },
  {
    id: "paris-agreement-in-force", headline: "Paris Agreement enters into force",
    summary: "The climate agreement took effect after enough countries, covering enough global emissions, had ratified it.",
    countries: ["FR"], date: d("2016-11-04"),
    sources: [wiki("Paris_Agreement"), official("UNFCCC", "https://unfccc.int/process-and-meetings/the-paris-agreement")],
    topics: ["Climate", "Treaties"], significance: 4, impact: 4, eventId: "paris-agreement",
  },
  {
    id: "mosul-offensive", headline: "Offensive to retake Mosul begins",
    summary: "Iraqi and allied forces began a months-long operation to recapture the city from the Islamic State group, displacing many civilians.",
    countries: ["IQ"], date: d("2016-10-17"),
    sources: [wiki("Battle_of_Mosul_(2016–2017)")], topics: ["Iraq", "Conflict", "Humanitarian aid"],
    image: img("11-humanitarian-aid-distribution-in-khazar-camp-sca", true), significance: 4, impact: 3,
  },
  {
    id: "panama-papers", headline: "Panama Papers leak exposes offshore finance",
    summary: "Journalists published reporting based on millions of leaked documents from a Panamanian law firm about offshore companies.",
    countries: ["PA"], date: d("2016-04-03"),
    sources: [wiki("Panama_Papers")], topics: ["Investigative journalism", "Tax havens"], significance: 3, impact: 3,
  },
  {
    id: "falcon9-landing", headline: "A Falcon 9 first stage lands upright for the first time",
    summary: "SpaceX landed an orbital rocket's first stage back on land after launch, a step toward reusable rockets.",
    countries: ["US"], date: d("2015-12-21"),
    sources: [wiki("Falcon_9_flight_20")], topics: ["SpaceX", "Reusable rockets"],
    image: img("20-45th-space-wing-supports-successful-falcon-9-l-2", true), significance: 3, impact: 3,
  },
  {
    id: "paris-agreement-adopted", headline: "Nearly 200 countries adopt the Paris Agreement",
    summary: "At COP21 near Paris, parties to the UN climate convention agreed to hold warming well below 2 °C and pursue 1.5 °C.",
    countries: ["FR"], date: d("2015-12-12"),
    sources: [wiki("Paris_Agreement"), official("UNFCCC", "https://unfccc.int/process-and-meetings/the-paris-agreement")],
    topics: ["Climate", "Treaties", "COP21"], image: img("07-cop21-2015-paris-le-bourget-conference-center-un"),
    significance: 5, impact: 5, eventId: "paris-agreement",
  },
  {
    id: "sdgs-adopted", headline: "UN adopts the Sustainable Development Goals",
    summary: "Member states adopted 17 global goals for 2030, including quality education for all.",
    countries: ["US"], date: d("2015-09-25"),
    sources: [wiki("Sustainable_Development_Goals")], topics: ["United Nations", "Development", "Education"],
    image: img("42-students-at-anis-school-a-baha-i-inspired-school", true), significance: 4, impact: 4,
  },
  {
    id: "malala-nobel", headline: "Malala Yousafzai becomes the youngest Nobel laureate",
    summary: "The education campaigner shared the Nobel Peace Prize with Kailash Satyarthi for their struggle for children's right to education.",
    countries: ["PK", "IN"], date: d("2014-10-10"),
    sources: [wiki("Malala_Yousafzai")], topics: ["Nobel Prize", "Education", "Children's rights"], significance: 3, impact: 3,
  },
  {
    id: "mars-orbiter-mission", headline: "India's Mars Orbiter Mission reaches Mars",
    summary: "ISRO's spacecraft entered orbit around Mars on its first attempt, launched on a PSLV rocket ten months earlier.",
    countries: ["IN"], date: d("2014-09-24"),
    sources: [wiki("Mars_Orbiter_Mission")], topics: ["Mars", "ISRO", "India"],
    image: img("25-isro-pslv-2020-11", true), significance: 3, impact: 3, eventId: "india-planetary",
  },
  {
    id: "ebola-pheic", headline: "WHO declares West Africa's Ebola outbreak an international emergency",
    summary: "The epidemic in Guinea, Liberia and Sierra Leone became the largest Ebola outbreak recorded.",
    countries: ["GN", "LR", "SL"], date: d("2014-08-08"),
    sources: [wiki("Western_African_Ebola_virus_epidemic")], topics: ["Ebola", "WHO", "Epidemics"], significance: 4, impact: 4,
  },
  {
    id: "world-cup-2014-final", headline: "Germany beat Argentina to win the World Cup",
    summary: "A goal in extra time at the Maracanã in Rio de Janeiro gave Germany their fourth men's World Cup.",
    countries: ["BR", "DE", "AR"], date: d("2014-07-13"),
    sources: [wiki("2014_FIFA_World_Cup_final")], topics: ["Football", "World Cup"],
    image: img("35-germany-and-argentina-face-off-in-the-final-of-t"), significance: 3, impact: 2,
  },
  // ---- 2008–2013 ------------------------------------------------------------------------------
  {
    id: "higgs-announcement", headline: "CERN announces the discovery of a Higgs-like boson",
    summary: "The ATLAS and CMS experiments at the Large Hadron Collider reported a new particle consistent with the Higgs boson.",
    countries: ["CH"], date: d("2012-07-04"),
    sources: [wiki("Higgs_boson"), official("CERN", "https://home.cern/science/physics/higgs-boson")],
    topics: ["Particle physics", "CERN"], image: img("24-views-of-the-lhc-tunnel-sector-3-4-tirage-2", true),
    significance: 4, impact: 3, eventId: "higgs",
  },
  {
    id: "sts-135-landing", headline: "Atlantis lands, ending the Space Shuttle programme",
    summary: "STS-135 returned to Kennedy Space Center, closing thirty years of Space Shuttle flights.",
    countries: ["US"], date: d("2011-07-21"),
    sources: [wiki("STS-135")], topics: ["Space Shuttle", "NASA", "ISS"],
    image: img("22-sts-135-final-flyaround-of-iss-1"), significance: 3, impact: 2, eventId: "shuttle-era",
  },
  {
    id: "tohoku-2011", headline: "Earthquake and tsunami strike north-eastern Japan",
    summary: "A magnitude 9.0–9.1 undersea earthquake triggered a tsunami and the Fukushima Daiichi nuclear accident.",
    countries: ["JP"], date: d("2011-03-11"),
    sources: [wiki("2011_Tōhoku_earthquake_and_tsunami")], topics: ["Earthquakes", "Tsunamis", "Tōhoku", "Fukushima", "Nuclear safety"],
    image: img("44-flickr-dvidshub-search-and-rescue-workers-arrive"), significance: 5, impact: 5,
  },
  {
    id: "arab-spring-tunisia", headline: "Protests in Tunisia spark the Arab Spring",
    summary: "Demonstrations that began in Tunisia spread across much of the Arab world in the following months.",
    countries: ["TN"], date: d("2010-12"),
    sources: [wiki("Arab_Spring")], topics: ["Protests", "Middle East", "North Africa"], significance: 5, impact: 5,
  },
  {
    id: "pakistan-floods-2010", headline: "Monsoon floods submerge large parts of Pakistan",
    summary: "Heavy monsoon rains caused flooding along the Indus river basin that affected millions of people.",
    countries: ["PK"], date: d("2010-07"),
    sources: [wiki("2010_Pakistan_floods")], topics: ["Floods", "Monsoon"],
    image: img("31-flickr-dvidshub-pakistan-humanitarian-aid-flood-"), significance: 4, impact: 4,
  },
  {
    id: "haiti-earthquake-2010", headline: "Magnitude 7.0 earthquake devastates Haiti",
    summary: "The earthquake struck near Port-au-Prince, causing enormous loss of life and an international relief effort.",
    countries: ["HT"], date: d("2010-01-12"),
    sources: [wiki("2010_Haiti_earthquake")], topics: ["Earthquakes", "Humanitarian aid"],
    image: img("45-unified-response-100119-n-bk480-147"), significance: 5, impact: 4,
  },
  {
    id: "lhc-first-beam", headline: "First beam circulates in the Large Hadron Collider",
    summary: "Protons completed their first laps of the 27 km collider at CERN near Geneva.",
    countries: ["CH"], date: d("2008-09-10"),
    sources: [wiki("Large_Hadron_Collider"), official("CERN", "https://home.cern/science/accelerators/large-hadron-collider")],
    topics: ["Particle physics", "CERN"], significance: 3, impact: 2, eventId: "higgs",
  },
  {
    id: "lehman-bankruptcy", headline: "Lehman Brothers files for bankruptcy",
    summary: "The collapse of the US investment bank became a defining moment of the 2008 global financial crisis.",
    countries: ["US"], date: d("2008-09-15"),
    sources: [wiki("Bankruptcy_of_Lehman_Brothers")], topics: ["Financial crisis", "Banking"],
    image: img("12-new-york-stock-exchange-trading-floor-on-wall-st", true), significance: 5, impact: 5,
  },
  {
    id: "beijing-2008-opening", headline: "Beijing opens the 2008 Summer Olympics",
    summary: "China hosted the Summer Olympic Games for the first time.",
    countries: ["CN"], date: d("2008-08-08"),
    sources: [wiki("2008_Summer_Olympics_opening_ceremony")], topics: ["Olympics", "China"],
    image: img("36-2008-summer-olympics-opening-ceremony-beijing-ch"), significance: 3, impact: 2,
  },
  // ---- 1990–2004 ------------------------------------------------------------------------------
  {
    id: "tsunami-2004", headline: "Indian Ocean earthquake and tsunami",
    summary: "A magnitude 9.1–9.3 earthquake off Sumatra sent tsunamis across the Indian Ocean, striking coasts in more than a dozen countries.",
    countries: ["ID", "LK", "IN", "TH"], date: d("2004-12-26"),
    sources: [wiki("2004_Indian_Ocean_earthquake_and_tsunami")], topics: ["Tsunamis", "Earthquakes"], significance: 5, impact: 5,
  },
  {
    id: "human-genome-complete", headline: "Human Genome Project declared complete",
    summary: "The international project announced it had finished sequencing the human genome to its stated standard.",
    countries: ["US", "GB"], date: d("2003-04"),
    sources: [wiki("Human_Genome_Project")], topics: ["Genetics", "Medicine"], significance: 4, impact: 4,
  },
  {
    id: "columbia-disaster", headline: "Space Shuttle Columbia is lost on re-entry",
    summary: "The orbiter broke apart over Texas on its return from a 16-day mission, killing all seven astronauts.",
    countries: ["US"], date: d("2003-02-01"),
    sources: [wiki("Space_Shuttle_Columbia_disaster")], topics: ["Space Shuttle", "NASA"], significance: 4, impact: 3, eventId: "shuttle-era",
  },
  {
    id: "wikipedia-launch", headline: "Wikipedia goes online",
    summary: "The free, volunteer-written online encyclopaedia was launched.",
    countries: ["US"], date: d("2001-01-15"),
    sources: [wiki("Wikipedia")], topics: ["Internet", "Knowledge"], significance: 3, impact: 4,
  },
  {
    id: "euro-launch", headline: "The euro is launched",
    summary: "Eleven EU countries adopted the euro for financial transactions; notes and coins followed in 2002.",
    countries: ["EU"], date: d("1999-01-01"),
    sources: [wiki("Euro")], topics: ["Currency", "European Union"], significance: 4, impact: 4,
  },
  {
    id: "kyoto-protocol", headline: "Kyoto Protocol adopted",
    summary: "Industrialised countries agreed binding targets to cut greenhouse gas emissions.",
    countries: ["JP"], date: d("1997-12-11"),
    sources: [wiki("Kyoto_Protocol")], topics: ["Climate", "Treaties"], significance: 4, impact: 4, eventId: "paris-agreement",
  },
  {
    id: "hubble-launch", headline: "Hubble Space Telescope is launched",
    summary: "Space Shuttle Discovery carried the telescope into orbit.",
    countries: ["US"], date: d("1990-04-24"),
    sources: [wiki("Hubble_Space_Telescope")], topics: ["Astronomy", "NASA"], significance: 3, impact: 3, eventId: "jwst",
  },
  {
    id: "mandela-released", headline: "Nelson Mandela is released from prison",
    summary: "After 27 years in prison, Mandela walked free, a turning point in the end of apartheid in South Africa.",
    countries: ["ZA"], date: d("1990-02-11"),
    sources: [wiki("Nelson_Mandela")], topics: ["Apartheid", "South Africa"], significance: 5, impact: 4,
  },
  // ---- before 1990 ----------------------------------------------------------------------------
  {
    id: "berlin-wall-falls", headline: "The Berlin Wall falls",
    summary: "East German authorities opened the border crossings and Berliners began tearing down the wall that had divided the city.",
    countries: ["DE"], date: d("1989-11-09"),
    sources: [wiki("Fall_of_the_Berlin_Wall")], topics: ["Cold War", "Germany"],
    image: img("47-fall-of-the-berlin-wall-1989-people-walking"), significance: 5, impact: 5,
  },
  {
    id: "www-proposal", headline: "Tim Berners-Lee proposes the World Wide Web",
    summary: "At CERN, Berners-Lee wrote the proposal for an information management system that became the web.",
    countries: ["CH"], date: d("1989-03"),
    sources: [wiki("World_Wide_Web")],
    topics: ["Internet", "CERN"], significance: 5, impact: 5,
  },
  {
    id: "gorbachev-un-1988", headline: "Gorbachev addresses the UN General Assembly",
    summary: "The Soviet leader announced unilateral cuts to Soviet armed forces in a speech in New York.",
    countries: ["SU", "US"], date: d("1988-12-07"),
    sources: [wiki("Mikhail_Gorbachev")], topics: ["Cold War", "United Nations"],
    image: img("46-rian-archive-828797-mikhail-gorbachev-addressing"), significance: 4, impact: 4,
  },
  {
    id: "montreal-protocol", headline: "Montreal Protocol signed to protect the ozone layer",
    summary: "Countries agreed to phase out the chemicals that deplete the ozone layer.",
    countries: ["CA"], date: d("1987-09-16"),
    sources: [wiki("Montreal_Protocol")], topics: ["Ozone layer", "Treaties"], significance: 4, impact: 4,
  },
  {
    id: "chernobyl", headline: "Chernobyl nuclear disaster",
    summary: "An explosion and fire at reactor 4 of the Chernobyl plant in Soviet Ukraine released radioactive material across Europe.",
    countries: ["UA", "SU"], date: d("1986-04-26"),
    sources: [wiki("Chernobyl_disaster")], topics: ["Nuclear safety", "Soviet Union"], significance: 5, impact: 5,
  },
  {
    id: "challenger-disaster", headline: "Challenger breaks apart after launch",
    summary: "The Space Shuttle broke apart 73 seconds after lift-off, killing its crew of seven.",
    countries: ["US"], date: d("1986-01-28"),
    sources: [wiki("Space_Shuttle_Challenger_disaster")], topics: ["Space Shuttle", "NASA"], significance: 4, impact: 3, eventId: "shuttle-era",
  },
  {
    id: "sts-1", headline: "Columbia flies the first Space Shuttle mission",
    summary: "The first orbital flight of the reusable Space Shuttle lasted just over two days.",
    countries: ["US"], date: d("1981-04-12"),
    sources: [wiki("STS-1")], topics: ["Space Shuttle", "NASA"], significance: 3, impact: 3, eventId: "shuttle-era",
  },
  {
    id: "borlaug-nobel", headline: "Norman Borlaug receives the Nobel Peace Prize",
    summary: "The agronomist was honoured for high-yield crop work associated with the Green Revolution.",
    countries: ["MX", "IN", "PK"], date: d("1970"),
    sources: [wiki("Norman_Borlaug")], topics: ["Green Revolution", "Food security"], significance: 3, impact: 4,
  },
  {
    id: "apollo-11", headline: "Apollo 11 lands on the Moon",
    summary: "Neil Armstrong and Buzz Aldrin became the first people to walk on the Moon.",
    countries: ["US"], date: d("1969-07-20"),
    sources: [wiki("Apollo_11"), official("NASA", "https://www.nasa.gov/mission/apollo-11/")],
    topics: ["Moon", "NASA", "Human spaceflight"], image: img("49-apollo-11-saturn-v-on-pad-at-night-48286445927"),
    significance: 5, impact: 5,
  },
  {
    id: "sputnik-1", headline: "Sputnik 1 becomes the first artificial satellite",
    summary: "The Soviet Union launched the first satellite into orbit, opening the space age.",
    countries: ["SU"], date: d("1957-10-04"),
    sources: [wiki("Sputnik_1")], topics: ["Satellites", "Space race"], significance: 5, impact: 5,
  },
  {
    id: "everest-1953", headline: "Hillary and Tenzing reach the summit of Everest",
    summary: "Edmund Hillary and Tenzing Norgay became the first climbers confirmed to have reached the summit.",
    countries: ["NP"], date: d("1953-05-29"),
    sources: [wiki("1953_British_Mount_Everest_expedition")], topics: ["Mountaineering"], significance: 3, impact: 2,
  },
  {
    id: "udhr", headline: "UN adopts the Universal Declaration of Human Rights",
    summary: "Meeting in Paris, the General Assembly set out fundamental rights to be universally protected.",
    countries: ["FR"], date: d("1948-12-10"),
    sources: [wiki("Universal_Declaration_of_Human_Rights")], topics: ["United Nations", "Human rights law"], significance: 5, impact: 5,
  },
  {
    id: "india-independence", headline: "India becomes independent",
    summary: "British rule in India ended and the independent dominions of India and Pakistan were created.",
    countries: ["IN", "PK"], date: d("1947-08-15"),
    sources: [wiki("Indian_Independence_Act_1947")], topics: ["Independence", "Partition"], significance: 5, impact: 5,
  },
  {
    id: "un-founded", headline: "The United Nations is founded",
    summary: "The UN Charter came into force after ratification by the five permanent Security Council members and a majority of signatories.",
    countries: ["US"], date: d("1945-10-24"),
    sources: [wiki("United_Nations")], topics: ["United Nations"],
    image: img("06-united-nations-security-council", true), significance: 5, impact: 5,
  },
];

/** Event clusters for the Intelligence section. Timeline entries are real dates. */

/** Each story with its reviewed classification (storyCategories.ts): primary, secondary, subcategories. */
export const DEMO_STORIES: Story[] = RAW_STORIES.map((s) => {
  const c = STORY_CATEGORIES[s.id];
  if (!c) throw new Error(`story ${s.id} has no classification`);
  return {
    ...s,
    category: c.primary,
    secondary: c.secondary ?? [],
    subcategories: c.subs.map(subRef),
    places: STORY_PLACES[s.id] ?? [],
    organisations: STORY_ORGANISATIONS[s.id] ?? [],
    sources: auditedSources(s.id, s.sources),
  };
});

export const DEMO_EVENTS: PulseEvent[] = [
  {
    id: "jwst", title: "James Webb Space Telescope", category: "space-astronomy", countries: ["US", "FR"],
    overview: "The successor to Hubble, built by NASA with the European and Canadian space agencies to observe the early universe in infrared light.",
    timeline: [
      { label: "Hubble launched", date: d("1990-04-24"), storyId: "hubble-launch" },
      { label: "Webb launched on Ariane 5", date: d("2021-12-25"), storyId: "webb-launch" },
      { label: "Arrives at its orbit around L2", date: d("2022-01-24") },
      { label: "First full-colour images released", date: d("2022-07-12"), storyId: "webb-first-images" },
    ],
    keyPoints: [
      { text: "Launched on 25 December 2021 from Kourou, French Guiana.", status: "verified" },
      { text: "Operates around the Sun–Earth L2 point, about 1.5 million km from Earth.", status: "verified" },
      { text: "Its infrared view lets astronomers study some of the earliest galaxies.", status: "reported" },
    ],
    whyItMatters: "Webb extends what Hubble began, looking further back in time; the two are often compared, so they are linked here.",
    related: ["shuttle-era"],
  },
  {
    id: "paris-agreement", title: "Paris Agreement on climate change", category: "climate-environment", countries: ["FR", "JP"],
    overview: "A treaty under the UN climate convention in which nearly every country set its own targets to limit global warming.",
    timeline: [
      { label: "Kyoto Protocol adopted", date: d("1997-12-11"), storyId: "kyoto-protocol" },
      { label: "Adopted at COP21", date: d("2015-12-12"), storyId: "paris-agreement-adopted" },
      { label: "Signed in New York", date: d("2016-04-22") },
      { label: "Enters into force", date: d("2016-11-04"), storyId: "paris-agreement-in-force" },
      { label: "IPCC AR6 synthesis published", date: d("2023-03-20"), storyId: "ipcc-ar6-synthesis" },
    ],
    keyPoints: [
      { text: "Aims to hold warming well below 2 °C and pursue efforts toward 1.5 °C.", status: "verified" },
      { text: "Countries set their own targets (nationally determined contributions).", status: "verified" },
      { text: "Whether pledged targets are enough to meet the goal is widely assessed as no.", status: "analysis" },
    ],
    whyItMatters: "It is the framework most national climate policies refer to; Kyoto is its predecessor, which is why both appear on the timeline.",
    related: ["covid-19"],
  },
  {
    id: "covid-19", title: "COVID-19 pandemic", category: "health-medicine", countries: ["CH", "CN"],
    overview: "The global outbreak of the disease caused by the SARS-CoV-2 coronavirus.",
    timeline: [
      { label: "WHO declares a public health emergency of international concern", date: d("2020-01-30") },
      { label: "WHO characterises it as a pandemic", date: d("2020-03-11"), storyId: "covid-pandemic" },
      { label: "UK becomes the first country to approve the Pfizer–BioNTech vaccine", date: d("2020-12-02") },
      { label: "WHO ends the emergency", date: d("2023-05-05"), storyId: "who-covid-emergency-ends" },
    ],
    keyPoints: [
      { text: "WHO characterised the outbreak as a pandemic on 11 March 2020.", status: "verified" },
      { text: "WHO ended the global health emergency on 5 May 2023.", status: "verified" },
      { text: "Excess-death estimates vary by method; figures are reported ranges, not exact counts.", status: "reported" },
    ],
    whyItMatters: "It reshaped health systems, economies and supply chains worldwide.",
    related: ["paris-agreement"],
  },
  {
    id: "higgs", title: "Search for the Higgs boson", category: "science-research", countries: ["CH"],
    overview: "The decades-long hunt for the particle linked to the mechanism that gives other particles mass.",
    timeline: [
      { label: "LHC first beam", date: d("2008-09-10"), storyId: "lhc-first-beam" },
      { label: "Discovery announced at CERN", date: d("2012-07-04"), storyId: "higgs-announcement" },
      { label: "Nobel Prize to Englert and Higgs announced", date: d("2013-10-08") },
    ],
    keyPoints: [
      { text: "ATLAS and CMS announced a new boson on 4 July 2012.", status: "verified" },
      { text: "Further data showed it behaves like the Standard Model Higgs boson.", status: "reported" },
    ],
    whyItMatters: "It confirmed a central piece of the Standard Model of particle physics.",
    related: ["jwst"],
  },
  {
    id: "shuttle-era", title: "From the Space Shuttle to commercial crew", category: "space-astronomy", countries: ["US"],
    overview: "Thirty years of Space Shuttle flights, its two losses, and the return of crewed launches from the US.",
    timeline: [
      { label: "First Shuttle flight, STS-1", date: d("1981-04-12"), storyId: "sts-1" },
      { label: "Challenger disaster", date: d("1986-01-28"), storyId: "challenger-disaster" },
      { label: "Columbia disaster", date: d("2003-02-01"), storyId: "columbia-disaster" },
      { label: "Final landing, STS-135", date: d("2011-07-21"), storyId: "sts-135-landing" },
      { label: "Crew Dragon Demo-2", date: d("2020-05-30"), storyId: "crew-dragon-demo2" },
    ],
    keyPoints: [
      { text: "The Shuttle flew 135 missions between 1981 and 2011.", status: "verified" },
      { text: "Between 2011 and 2020 US astronauts reached the ISS on Russian Soyuz spacecraft.", status: "verified" },
    ],
    whyItMatters: "It shows how human spaceflight moved from a government vehicle to commercially built ones.",
    related: ["jwst", "india-planetary"],
  },
  {
    id: "india-planetary", title: "India's planetary missions", category: "space-astronomy", countries: ["IN"],
    overview: "ISRO's low-cost missions to Mars and the Moon.",
    timeline: [
      { label: "Mars Orbiter Mission enters Mars orbit", date: d("2014-09-24"), storyId: "mars-orbiter-mission" },
      { label: "Chandrayaan-3 lands near the lunar south pole", date: d("2023-08-23"), storyId: "chandrayaan-3" },
    ],
    keyPoints: [
      { text: "The Mars Orbiter Mission reached Mars orbit on its first attempt.", status: "verified" },
      { text: "Chandrayaan-3 made India the fourth country to soft-land on the Moon.", status: "verified" },
    ],
    whyItMatters: "India joined a small group of countries with successful Mars and lunar landing missions.",
    related: ["shuttle-era"],
  },
];

/** Each story's links before the source audit (tests check that none was dropped). */
export const RAW_SOURCES: [string, SourceLink[]][] = RAW_STORIES.map((s) => [s.id, s.sources]);
