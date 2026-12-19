"use client";

import { useState, type ReactNode } from "react";
import { useArchiveSearch } from "@/lib/pulse/archive";
import type { ArchiveQuery } from "@/lib/pulse/archiveQuery";
import { meaningsOf } from "@/lib/pulse/ambiguous";
import { pulseActions } from "@/lib/pulse/store";
import type { RegionId, Story, StoryQuery } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { ArchiveResults, Filters, NoLatest, useCounts, WindowBadge } from "../ui/archive";
import { Icon } from "../ui/Icon";
import { GeoFilters } from "../ui/GeoFilters";
import { Chip, DataBadge, Panel, StoryCard } from "../ui/primitives";
import { Select } from "./HomeView";

export function ViewShell({ eyebrow, title, intro, badge, children }: { eyebrow: string; title: string; intro?: ReactNode; badge?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-3 pt-8 pb-24 sm:px-8 sm:pt-12">
      <Panel as="div" className="px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">{eyebrow}</p>
            <h1 className="mt-2 font-display text-[clamp(1.9rem,4.2vw,3.2rem)] leading-[0.98] font-black tracking-[-0.01em] uppercase">{title}</h1>
            {intro && <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-wp-fg/70">{intro}</p>}
          </div>
          {badge ?? <DataBadge />}
        </div>
      </Panel>
      {children}
    </div>
  );
}

const SORTS: [NonNullable<StoryQuery["sort"]>, string][] = [
  ["newest", "Newest"],
  ["oldest", "Oldest"],
  ["significance", "Most significant"],
];

/**
 * Explore: free-text search plus category, subcategory, region, country, place, organisation and
 * sort filters, all combinable and kept in the URL. Without a search it lists the last three days
 * only; typing one (or `scope=all`) searches the whole stored archive on the server.
 */
export function ExploreView() {
  const { service, route, setParams } = usePulse();
  const tax = service.taxonomy;
  const geo = service.geo;
  const counts = useCounts();
  const p = route.params;
  // Countries in links may be alpha-3 codes or names too.
  const country = p.country ? (geo.resolveCountry(p.country) ?? p.country) : "";
  const organisation = p.organisation ? (geo.resolveOrganisation(p.organisation) ?? p.organisation) : "";
  // Old category slugs in saved links still work.
  const category = p.category ? (tax.resolve(p.category) ?? p.category) : "";
  const subs = category ? tax.children(category) : [];
  const query: StoryQuery = {
    text: p.q || undefined,
    category: category || undefined,
    subcategory: p.subcategory || undefined,
    region: (p.region as RegionId) || undefined,
    country: country || undefined,
    place: p.place || undefined,
    organisation: organisation || undefined,
    sort: (p.sort as StoryQuery["sort"]) || "newest",
  };
  const searching = !!p.q || p.scope === "all";
  const search = useArchiveSearch(searching ? ({ ...query, sort: (p.sort as ArchiveQuery["sort"]) || (p.q ? "relevance" : "newest") } satisfies ArchiveQuery) : null);
  const latest = searching ? [] : service.query(query);
  const [text, setText] = useState(p.q ?? "");
  const [lastQ, setLastQ] = useState(p.q ?? "");
  if ((p.q ?? "") !== lastQ) {
    setLastQ(p.q ?? "");
    setText(p.q ?? "");
  }
  // Clearing the search goes back to the latest news.
  const update = (k: string, v: string) => setParams({ ...p, [k]: v, ...(k === "q" && !v ? { scope: "" } : {}) });
  const active = [
    p.q && ["q", `“${p.q}”`],
    p.category && ["category", tax.name(p.category, true)],
    p.subcategory && ["subcategory", tax.name(p.subcategory)],
    p.region && ["region", geo.region(p.region)?.name ?? p.region],
    country && ["country", geo.countryName(country)],
    p.place && ["place", geo.place(p.place)?.name ?? p.place],
    organisation && ["organisation", geo.organisation(organisation)?.acronym ?? geo.organisation(organisation)?.name ?? organisation],
  ].filter(Boolean) as [string, string][];

  return (
    <ViewShell eyebrow="Explore" title="Search the world" intro={searching ? "Everything stored in World Pulse, old and new." : "News from the last three days. To find older stories, search by date, headline, topic, person or place."} badge={searching ? undefined : <WindowBadge />}>
      <Panel as="div" className="p-4 sm:p-6">
        <form
          role="search"
          className="relative"
          onSubmit={(e) => {
            e.preventDefault();
            pulseActions.rememberSearch(text);
            update("q", text.trim());
          }}
        >
          <label htmlFor="explore-q" className="sr-only">
            Search stories
          </label>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-wp-muted" />
          <input
            id="explore-q"
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value) update("q", "");
            }}
            placeholder="A headline, topic, place or date (26 December 2004)"
            className="h-12 w-full rounded-full border border-white/15 bg-black/70 pr-28 pl-11 text-[14.5px] placeholder:text-wp-muted focus:border-wp-fg/50 focus:outline-none"
          />
          <button type="submit" className="absolute top-1.5 right-1.5 bottom-1.5 rounded-full bg-wp-fg max-sm:inset-y-0 max-sm:right-0 px-5 text-[13px] font-semibold text-black hover:bg-white">
            Search
          </button>
        </form>
        <Filters active={active.filter(([k]) => k !== "q").length} className="mt-4 flex flex-wrap items-center gap-2">
          <Select label="Category" value={category} onChange={(v) => setParams({ ...p, category: v, subcategory: "" })} options={[["", "All categories"], ...tax.top.map((c) => [c.slug, c.name] as [string, string])]} />
          {subs.length > 0 && (
            <Select label="Subcategory" value={p.subcategory ?? ""} onChange={(v) => update("subcategory", v)} options={[["", `All of ${tax.name(category, true)}`], ...subs.map((c) => [c.slug, c.name] as [string, string])]} />
          )}
          <GeoFilters geo={geo} counts={counts} value={{ region: p.region, country, place: p.place }} onChange={(g) => setParams({ ...p, ...g })} />
          <Select
            label="Organisation"
            value={organisation}
            onChange={(v) => update("organisation", v)}
            options={[
              ["", "Any organisation"],
              ...[...geo.organisations]
                .sort((a, b) => (counts?.organisation.get(b.id) ?? 0) - (counts?.organisation.get(a.id) ?? 0) || (a.acronym ?? a.name).localeCompare(b.acronym ?? b.name))
                .map((o) => [o.id, `${o.acronym ?? o.name}${counts ? ` · ${counts.organisation.get(o.id) ?? 0}` : ""}`] as [string, string]),
            ]}
          />
          <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
          {(p.q ? [["", "Best match"] as const, ...SORTS] : SORTS).map(([v, l]) => (
            <Chip key={v} active={(p.sort || (p.q ? "" : "newest")) === v} onClick={() => update("sort", v)}>
              {l}
            </Chip>
          ))}
        </Filters>
        {/* A name with several meanings: these are stories with the word; offer each meaning. */}
        {p.q && !country && !p.region && meaningsOf(p.q).length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-wp-fg/75">Looking for one in particular?</span>
            {meaningsOf(p.q).map(({ label, hint, search: m }) => (
              <Chip key={label + hint} onClick={() => setParams({ scope: "all", ...(m.country ? { country: m.country } : m.region ? { region: m.region } : { q: m.q ?? "", ...(m.within ? { country: m.within } : {}) }) })}>
                {label} · {hint}
              </Chip>
            ))}
          </div>
        )}
        {active.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-wp-muted">
            <span>Filtered by</span>
            {active.map(([k, l]) => (
              <button key={k} type="button" onClick={() => update(k, "")} className="wp-touch inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-wp-fg/85 hover:bg-white/[0.14]" aria-label={`Remove filter ${l}`}>
                {l} <Icon name="close" className="size-3" />
              </button>
            ))}
            <button type="button" onClick={() => setParams({})} className="wp-touch underline underline-offset-2 hover:text-wp-fg">
              Clear all
            </button>
          </div>
        )}
      </Panel>

      <Panel as="div" className="p-4 sm:p-6">
        {searching ? (
          <ArchiveResults search={search} asked={p.q ? `“${p.q}”` : "these filters"} note="Searched all stored news, old and new." onCorrect={p.q ? { text: p.q, run: (q) => update("q", q) } : undefined}>
            {(stories) => <StoryGrid stories={stories} />}
          </ArchiveResults>
        ) : latest.length ? (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-wp-muted" aria-live="polite">
                {latest.length} {latest.length === 1 ? "story" : "stories"} from the last three days
              </p>
              <button type="button" onClick={() => update("scope", "all")} className="wp-touch text-[13px] text-wp-fg/80 underline underline-offset-4 hover:text-wp-fg">
                Include older news
              </button>
            </div>
            <StoryGrid stories={latest} />
          </>
        ) : (
          <NoLatest what={active.length ? "Nothing here" : "No news"} onOlder={active.length ? () => update("scope", "all") : undefined} />
        )}
      </Panel>
    </ViewShell>
  );
}

function StoryGrid({ stories }: { stories: Story[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {stories.map((s) => (
        <StoryCard key={s.id} story={s} variant="feature" headingLevel={2} />
      ))}
    </div>
  );
}
