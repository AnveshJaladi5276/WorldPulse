"use client";

import { useArchiveSearch, useCalendar, useFacets } from "@/lib/pulse/archive";
import type { ArchiveQuery } from "@/lib/pulse/archiveQuery";
import { endOf, formatFuzzy, formatRange, localDay, monthName } from "@/lib/pulse/dates";
import type { Story } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { ArchiveResults, Filters, useCounts } from "../ui/archive";
import { GeoFilters } from "../ui/GeoFilters";
import { Panel, StoryCard } from "../ui/primitives";
import { ViewShell } from "./ExploreView";
import { OldNewsSearch, Select } from "./HomeView";

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * Historical archive: search older news by date, headline or words, or pick a year → month → day or a
 * custom date range, with region, country, place and category filters. Nothing is listed until the
 * reader searches or picks something. The whole stored archive is searched, a page at a time, with no
 * recent-days limit. Results show as a timeline. Dates are only as precise as the record.
 */
export function ArchiveView() {
  const { service, route, setParams } = usePulse();
  const p = route.params;
  const year = p.year ? Number(p.year) : undefined;
  const month = year && p.month ? Number(p.month) : undefined;
  const day = month && p.day ? Number(p.day) : undefined;

  // A custom range wins over year/month/day browsing.
  let from = p.from || undefined;
  let to = p.to || undefined;
  if (!from && !to && year) {
    from = `${year}-${pad(month ?? 1)}-${pad(day ?? 1)}`;
    to = `${year}-${pad(month ?? 12)}-${pad(day ?? lastDay(year, month ?? 12))}`;
  }
  const tax = service.taxonomy;
  const category = p.category ? (tax.resolve(p.category) ?? p.category) : "";
  const subs = category ? tax.children(category) : [];
  const geo = service.geo;
  const counts = useCounts();
  const country = p.country ? (geo.resolveCountry(p.country) ?? p.country) : "";
  const dateField = p.by === "published" || p.by === "event" ? p.by : "any";
  const filters: ArchiveQuery = { text: p.q || undefined, from, to, dateField, region: p.region || undefined, country: country || undefined, place: p.place || undefined, category: category || undefined, subcategory: p.subcategory || undefined, sort: p.sort === "newest" ? "newest" : "oldest" };
  const asked = Object.entries(p).some(([k, v]) => k !== "sort" && k !== "by" && v);
  const search = useArchiveSearch(asked ? filters : null);
  const facets = useFacets();
  const years = facets.value?.years ?? [];
  const monthsInYear = useCalendar(year).map((m) => [m.value, m.count] as const);
  const daysInMonth = useCalendar(month ? year : undefined, month).map((d) => d.value);
  const span = from || to ? `${from ?? "…"} to ${to ?? "…"}` : "";
  const query = [p.q && `“${p.q}”`, span].filter(Boolean).join(", ") || "these filters";

  const set = (next: Record<string, string>) => setParams({ ...p, ...next });
  const browse = (y?: number, m?: number, d?: number) => set({ year: y ? String(y) : "", month: m ? String(m) : "", day: d ? String(d) : "", from: "", to: "" });
  const decades = [...new Set(years.map((y) => Math.floor(y.year / 10) * 10))];

  return (
    <ViewShell eyebrow="Historical archive" title="Search through time" intro="Older news, found by date, headline or topic. Each record shows its date only as precisely as it is known.">
      <Panel as="div" className="p-4 sm:p-6">
        <OldNewsSearch value={p.q ?? ""} onSearch={(q) => set({ q })} />
        {/* Starts open on phones until something is searched for; a new search closes it. */}
        <Filters key={p.q ?? ""} label="Dates and filters" startOpen={!asked} active={Object.entries(p).filter(([k, v]) => v && k !== "q" && k !== "sort" && k !== "by").length} className="mt-4 flex flex-col gap-4">
          <div>
            <p className="mb-2 font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">Year</p>
            <div className="flex flex-wrap gap-1.5">
              {year && <YearButton active={false} onClick={() => browse()}>Any</YearButton>}
              {decades.map((dec) => (
                <span key={dec} className="flex flex-wrap items-center gap-1.5">
                  <span className="ml-1 text-[12px] text-wp-muted">{dec}s</span>
                  {years
                    .filter((y) => Math.floor(y.year / 10) * 10 === dec)
                    .map((y) => (
                      <YearButton key={y.year} active={year === y.year} onClick={() => browse(y.year)} title={`${y.count} ${y.count === 1 ? "story" : "stories"}`}>
                        {y.year}
                      </YearButton>
                    ))}
                </span>
              ))}
            </div>
          </div>
          {year && (
            <div>
              <p className="mb-2 font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">Month in {year}</p>
              <div className="flex flex-wrap gap-1.5">
                <YearButton active={!month} onClick={() => browse(year)}>
                  Whole year
                </YearButton>
                {monthsInYear.map(([m, n]) => (
                  <YearButton key={m} active={month === m} onClick={() => browse(year, m)} title={`${n} stories`}>
                    {monthName(m, true)}
                  </YearButton>
                ))}
              </div>
            </div>
          )}
          {month && daysInMonth.length > 0 && (
            <div>
              <p className="mb-2 font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">
                Day in {monthName(month)} {year}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <YearButton active={!day} onClick={() => browse(year, month)}>
                  Whole month
                </YearButton>
                {daysInMonth.map((d) => (
                  <YearButton key={d} active={day === d} onClick={() => browse(year, month, d)}>
                    {d}
                  </YearButton>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3 border-t border-white/[0.07] pt-4">
            <DateField label="From" value={p.from ?? ""} onChange={(v) => set({ from: v, year: "", month: "", day: "" })} />
            <DateField label="To" value={p.to ?? ""} onChange={(v) => set({ to: v, year: "", month: "", day: "" })} />
            <GeoFilters geo={geo} counts={counts} value={{ region: p.region, country, place: p.place }} onChange={(g) => set(g)} />
            <Select label="Category" value={category} onChange={(v) => set({ category: v, subcategory: "" })} options={[["", "All categories"], ...tax.top.map((c) => [c.slug, c.name] as [string, string])]} />
            {subs.length > 0 && (
              <Select label="Subcategory" value={p.subcategory ?? ""} onChange={(v) => set({ subcategory: v })} options={[["", `All of ${tax.name(category, true)}`], ...subs.map((c) => [c.slug, c.name] as [string, string])]} />
            )}
            <Select label="Which date" value={dateField} onChange={(v) => set({ by: v === "any" ? "" : v })} options={[["any", "Published or happened"], ["published", "Date published"], ["event", "Date of the event"]]} />
            <Select label="Order" value={p.sort === "newest" ? "newest" : "oldest"} onChange={(v) => set({ sort: v })} options={[["oldest", "Oldest first"], ["newest", "Newest first"]]} />
            {Object.values(p).some(Boolean) && (
              <button type="button" onClick={() => setParams({})} className="wp-touch h-8 text-[12.5px] text-wp-muted underline underline-offset-2 hover:text-wp-fg">
                Reset
              </button>
            )}
          </div>
        </Filters>
      </Panel>

      <Panel as="div" className="p-4 sm:p-6">
        {asked ? (
          <ArchiveResults search={search} asked={query} note={span ? `Dates: ${span}.` : undefined} onCorrect={p.q ? { text: p.q, run: (q) => set({ q }) } : undefined}>
            {(stories) => <Timeline stories={stories} />}
          </ArchiveResults>
        ) : (
          <p className="py-8 text-center text-[14px] text-wp-muted">
            {facets.status === "error" && !facets.value ? "The list of years couldn't be loaded, but you can still search for a date, a headline or a topic." : "Search for a date, a headline or a topic, or pick a year above."}
          </p>
        )}
      </Panel>
    </ViewShell>
  );
}

/** The day a story is placed at: when it was published, or when it happened for a curated record. */
const placed = (s: Story) => (s.publishedAt ? localDay(new Date(s.publishedAt)) : endOf(s.date));

function Timeline({ stories }: { stories: Story[] }) {
  return (
    <ol className="relative ml-2 border-l border-white/[0.12] sm:ml-24">
      {stories.map((s, i) => {
        const day = placed(s);
        const y = day.slice(0, 4);
        const showYear = i === 0 || placed(stories[i - 1]).slice(0, 4) !== y;
        return (
          <li key={s.id} className="relative pb-6 pl-6">
            <span aria-hidden className="absolute top-1.5 -left-[4.5px] size-2 rounded-full bg-wp-fg" />
            {showYear && <span className="absolute top-0 -left-24 hidden w-20 text-right font-display text-[18px] font-extrabold sm:block">{y}</span>}
            <p className="mb-1 font-label text-[12px] tracking-[0.12em] text-wp-muted uppercase">
              {s.publishedAt ? (
                <>
                  Published <time dateTime={s.publishedAt}>{formatFuzzy({ value: day, precision: "day" }, true)}</time>
                  {s.eventDated && <> · Event {formatRange(s.date, s.endDate)}</>}
                </>
              ) : (
                <time dateTime={day}>{formatFuzzy(s.date, true)}</time>
              )}
            </p>
            <StoryCard story={s} variant="compact" headingLevel={2} />
          </li>
        );
      })}
    </ol>
  );
}

function YearButton({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className="wp-touch rounded-lg border border-white/10 px-2.5 py-1 text-[12.5px] text-wp-fg/75 tabular-nums hover:border-white/30 hover:text-wp-fg aria-pressed:border-wp-fg aria-pressed:bg-wp-fg aria-pressed:text-black"
    >
      {children}
    </button>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-[12px] text-wp-muted">
      {label}
      <input
        type="date"
        value={value}
        min="1900-01-01"
        max="2100-12-31"
        onChange={(e) => onChange(e.target.value)}
        className="wp-touch h-8 rounded-full border border-white/15 bg-black px-3 text-[12.5px] text-wp-fg [color-scheme:dark] focus:border-wp-fg/50 focus:outline-none"
      />
    </label>
  );
}
