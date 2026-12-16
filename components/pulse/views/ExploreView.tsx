"use client";

import { useState, type ReactNode } from "react";
import { CATEGORIES, categoryName } from "@/lib/pulse/data/categories";
import { COUNTRIES, countryName, REGION_BY_ID } from "@/lib/pulse/data/geography";
import { pulseActions } from "@/lib/pulse/store";
import type { RegionId, StoryQuery } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { Icon } from "../ui/Icon";
import { Chip, DemoBadge, Panel, StoryCard } from "../ui/primitives";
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
          {badge ?? <DemoBadge />}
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

/** Explore: free-text search plus category, region, country and sort filters, kept in the URL. */
export function ExploreView() {
  const { service, route, setParams } = usePulse();
  const p = route.params;
  const query: StoryQuery = {
    text: p.q || undefined,
    category: p.category || undefined,
    region: (p.region as RegionId) || undefined,
    country: p.country || undefined,
    sort: (p.sort as StoryQuery["sort"]) || "newest",
  };
  const results = service.query(query);
  const [text, setText] = useState(p.q ?? "");
  const [lastQ, setLastQ] = useState(p.q ?? "");
  if ((p.q ?? "") !== lastQ) {
    setLastQ(p.q ?? "");
    setText(p.q ?? "");
  }
  const update = (k: string, v: string) => setParams({ ...p, [k]: v });
  const active = [
    p.q && ["q", `“${p.q}”`],
    p.category && ["category", categoryName(p.category, true)],
    p.region && ["region", REGION_BY_ID.get(p.region as RegionId)?.name ?? p.region],
    p.country && ["country", countryName(p.country)],
  ].filter(Boolean) as [string, string][];

  return (
    <ViewShell eyebrow="Explore" title="Search the world" intro="Search stories by headline, topic, place, category or source, then narrow with filters.">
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
            placeholder="Search global news, countries, events, people and topics..."
            className="h-12 w-full rounded-full border border-white/15 bg-black/70 pr-28 pl-11 text-[14.5px] placeholder:text-wp-muted focus:border-wp-fg/50 focus:outline-none"
          />
          <button type="submit" className="absolute top-1.5 right-1.5 bottom-1.5 rounded-full bg-wp-fg px-5 text-[13px] font-semibold text-black hover:bg-white">
            Search
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Select label="Category" value={p.category ?? ""} onChange={(v) => update("category", v)} options={[["", "All categories"], ...CATEGORIES.map((c) => [c.slug, c.name] as [string, string])]} />
          <Select label="Region" value={p.region ?? ""} onChange={(v) => setParams({ ...p, region: v, country: "" })} options={[["", "All regions"], ...service.regions.map((r) => [r.id, r.name] as [string, string])]} />
          <Select
            label="Country"
            value={p.country ?? ""}
            onChange={(v) => update("country", v)}
            options={[["", "All countries"], ...COUNTRIES.filter((c) => !p.region || c.region === p.region).map((c) => [c.code, c.name] as [string, string])]}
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
          {results.length} {results.length === 1 ? "story" : "stories"}
        </p>
        {results.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {results.map((s) => (
              <StoryCard key={s.id} story={s} variant="feature" headingLevel={2} />
            ))}
          </div>
        ) : (
          <div className="py-10 text-center">
            <p className="text-[15px]">No stories match.</p>
            <p className="mt-1 text-[13px] text-wp-muted">Try fewer words or remove a filter.</p>
          </div>
        )}
      </Panel>
    </ViewShell>
  );
}
