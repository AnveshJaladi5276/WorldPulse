"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ORGANISATION_KINDS } from "@/lib/pulse/data/organisations";
import { pulseActions } from "@/lib/pulse/store";
import type { RegionId, StoryQuery } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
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
            <p className="font-label text-[10.5px] tracking-[0.32em] text-wp-muted uppercase">{eyebrow}</p>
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
 * sort filters, all combinable and kept in the URL. Without a search it lists the latest news only;
 * typing one (or arriving from the search bar, `scope=all`) looks through everything, old and new.
 */
export function ExploreView() {
  const { service, route, setParams } = usePulse();
  const tax = service.taxonomy;
  const geo = service.geo;
  const counts = useMemo(() => service.geoCounts(), [service]);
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
  const found = p.q ? service.search(p.q, { ...query, text: undefined, sort: p.sort ? query.sort : undefined } as Omit<StoryQuery, "text" | "limit">) : null;
  const results = found ? found.stories : service.query({ ...query, latest: !searching });
  const older = searching ? 0 : service.query(query).length - results.length;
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
    <ViewShell eyebrow="Explore" title="Search the world" intro="The latest news. To find older stories, search by date, headline, topic or place.">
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
          <button type="submit" className="absolute top-1.5 right-1.5 bottom-1.5 rounded-full bg-wp-fg px-5 text-[13px] font-semibold text-black hover:bg-white">
            Search
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-2">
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
                .sort((a, b) => (counts.organisation.get(b.id) ?? 0) - (counts.organisation.get(a.id) ?? 0) || (a.acronym ?? a.name).localeCompare(b.acronym ?? b.name))
                .map((o) => [o.id, `${o.acronym ?? o.name} · ${counts.organisation.get(o.id) ?? 0}`] as [string, string]),
            ]}
          />
          <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
          {SORTS.map(([v, l]) => (
            <Chip key={v} active={(p.sort || "newest") === v} onClick={() => update("sort", v)}>
              {l}
            </Chip>
          ))}
        </div>
        {active.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-wp-muted">
            <span>Filtered by</span>
            {active.map(([k, l]) => (
              <button key={k} type="button" onClick={() => update(k, "")} className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-wp-fg/85 hover:bg-white/[0.14]" aria-label={`Remove filter ${l}`}>
                {l} <Icon name="close" className="size-3" />
              </button>
            ))}
            <button type="button" onClick={() => setParams({})} className="underline underline-offset-2 hover:text-wp-fg">
              Clear all
            </button>
          </div>
        )}
      </Panel>

      <Panel as="div" className="p-4 sm:p-6">
        <p className="mb-5 text-[13px] text-wp-muted" aria-live="polite">
          {searching
            ? found && !found.exact && results.length
              ? `Nothing matches “${p.q}” exactly. ${results.length} closest ${results.length === 1 ? "story" : "stories"}`
              : `${results.length} ${results.length === 1 ? "story" : "stories"}, old and new`
            : `${results.length} latest ${results.length === 1 ? "story" : "stories"}. Search to find older news.`}
        </p>
        {results.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {results.map((s) => (
              <StoryCard key={s.id} story={s} variant="feature" headingLevel={2} />
            ))}
          </div>
        ) : older > 0 ? (
          <div className="py-10 text-center">
            <p className="text-[15px]">Nothing here in the latest news.</p>
            <button type="button" onClick={() => update("scope", "all")} className="mt-3 rounded-full bg-wp-fg px-5 py-2 text-[13px] font-semibold text-black hover:bg-white">
              Search older news ({older})
            </button>
          </div>
        ) : (
          <div className="py-10 text-center">
            {category && !p.q && !p.region && !country && !p.place && !organisation ? (
              <>
                <p className="text-[15px]">No stories in {tax.name(p.subcategory || category)} yet.</p>
                <p className="mt-1 text-[13px] text-wp-muted">The category is supported; there is no verified content for it in this collection yet. Nothing is made up to fill it.</p>
              </>
            ) : !p.q && !category && (p.region || country || p.place || organisation) && [p.region, country, p.place, organisation].filter(Boolean).length === 1 ? (
              <>
                <p className="text-[15px]">
                  No stories {organisation ? "naming" : "from"} {active.find(([k]) => k !== "sort")?.[1]} yet.
                </p>
                <p className="mt-1 text-[13px] text-wp-muted">
                  {organisation ? `This ${(ORGANISATION_KINDS[geo.organisation(organisation)?.kind ?? ""] ?? "organisation").toLowerCase()} is listed` : `${active.find(([k]) => k !== "sort")?.[1]} is covered`}; there is no content for it in this collection
                  yet. Nothing is made up to fill it.
                </p>
              </>
            ) : (
              <>
                <p className="text-[15px]">No stories match.</p>
                <p className="mt-1 text-[13px] text-wp-muted">Try fewer words or remove a filter.</p>
              </>
            )}
          </div>
        )}
      </Panel>
    </ViewShell>
  );
}
