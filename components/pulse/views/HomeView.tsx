"use client";

import { useMemo, useState } from "react";
import { COUNTRIES, countryName } from "@/lib/pulse/data/geography";
import { useFacets } from "@/lib/pulse/archive";
import { formatFuzzy, localDay } from "@/lib/pulse/dates";
import type { Story } from "@/lib/pulse/types";
import { usePulseState } from "@/lib/pulse/store";
import { currentStreak, STREAK_RULE } from "@/lib/pulse/streak";
import { useNow, useToday } from "../clock";
import { href, usePulse } from "../PulseProvider";
import { GlobalSearch } from "../shell/GlobalSearch";
import { NoLatest, useNothing, WindowBadge } from "../ui/archive";
import { Icon } from "../ui/Icon";
import { Chip, DemoBadge, Panel, relativeTime, SectionHeader, StoryCard, TextButton } from "../ui/primitives";

export function HomeView({ webgl }: { webgl: boolean }) {
  return (
    <>
      <Hero webgl={webgl} />
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-3 pb-24 sm:px-8">
        <Snapshot />
        <TopHeadlines />
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <BreakingNews />
          <StreakMini />
        </div>
        <Trending />
        <RegionalPulse />
        <CategorySpotlight />
        <div className="grid gap-6 lg:grid-cols-2">
          <ArchiveTeaser />
          <IntelligenceTeaser />
        </div>
      </div>
    </>
  );
}

function Hero({ webgl }: { webgl: boolean }) {
  return (
    <section id="top" className="relative flex min-h-[calc(100svh-4rem)] flex-col items-center px-5 pt-[clamp(2.5rem,9vh,6rem)] text-center">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(ellipse_60%_55%_at_50%_28%,rgb(0_0_0/0.72),transparent_75%)]" />
      <p className="relative font-label text-[11px] tracking-[0.42em] text-wp-muted uppercase">The world. Connected.</p>
      <h1 className="relative mt-4 font-display text-[clamp(2.4rem,7vw,5.6rem)] leading-[0.92] font-black tracking-[-0.01em] uppercase">The world, right now.</h1>
      <p className="relative mt-4 text-[clamp(0.95rem,1.4vw,1.15rem)] text-wp-fg/75">The World, In Every Pulse.</p>
      <div data-hero-search className="pointer-events-auto relative z-20 mt-8 w-full max-w-2xl">
        <GlobalSearch />
      </div>
      <div className="relative mt-auto mb-6 flex flex-col items-center gap-3">
        {webgl && (
          <p className="font-label text-[10.5px] tracking-[0.3em] text-wp-muted/80 uppercase">
            Drag to turn Earth<span className="hidden sm:inline"> · ctrl + scroll or pinch to zoom</span>
          </p>
        )}
        <a href="#snapshot" className="wp-glass-bar pointer-events-auto inline-flex items-center gap-2 rounded-full px-4 py-2 text-[12.5px] text-wp-fg/80 transition-colors hover:border-[rgb(245_242_233/0.3)] hover:text-wp-fg">
          Today&apos;s briefing <Icon name="arrow" className="size-3.5 rotate-90" />
        </a>
      </div>
    </section>
  );
}

function Snapshot() {
  const { service, data } = usePulse();
  // Counts of the whole archive, from the API (the dashboard itself holds only the latest news).
  const { value: f, status } = useFacets();
  const n = (v?: number) => (v === undefined ? "–" : v.toLocaleString());
  const stats: [string, string][] = [
    [n(f?.total), "Stories"],
    [n(f && service.events().length), "Tracked events"],
    [n(f && Object.keys(f.country).length), "Countries"],
    [n(f && service.regions.filter((r) => f.region[r.id]).length), "Continents"],
    [n(f && service.taxonomy.top.filter((c) => f.category[c.slug]).length), "Categories"],
    [f?.years.length ? `${f.years[f.years.length - 1].year}–${f.years[0].year}` : "–", "Years covered"],
  ];
  return (
    <Panel depth={3} id="snapshot" aria-labelledby="snapshot-title" className="scroll-mt-20 p-5 sm:p-7">
      <SectionHeader
        id="snapshot-title"
        eyebrow="Global snapshot"
        title="What's in World Pulse"
        intro={
          !f
            ? status === "error"
              ? "The archive's counts couldn't be loaded."
              : "Counting what the archive holds…"
            : data.ingested > 0
            ? `${data.curated} curated historical records (demonstration data) and ${data.ingested} reports collected from publishers. Counts of everything searchable in World Pulse — not global statistics.`
              : "Everything searchable in World Pulse: the curated demonstration dataset — not live global statistics."
        }
      />
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-wp-line bg-wp-line sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([v, l]) => (
          <div key={l} className="bg-[rgb(8_8_8/0.72)] px-4 py-4">
            <dt className="text-[12px] text-wp-muted">{l}</dt>
            <dd className="mt-1 font-display text-[1.6rem] font-extrabold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function TopHeadlines() {
  const { service, navigate } = usePulse();
  const { lead, features, more } = useMemo(() => {
    const recent = service.query();
    const lead = recent.find((s) => s.image && s.significance >= 4) ?? (recent[0] as Story | undefined);
    const rest = recent.filter((s) => s !== lead);
    const features = rest.filter((s) => s.image).slice(0, 4);
    const more = rest.filter((s) => !features.includes(s)).slice(0, 6);
    return { lead, features, more };
  }, [service]);
  return (
    <Panel depth={3} aria-labelledby="headlines-title" className="p-4 sm:p-7">
      <SectionHeader
        id="headlines-title"
        eyebrow="Top headlines"
        title="The most recent developments"
        intro="Published in the last three days, newest first, each linked to its original source. For anything older, search."
        badge={<WindowBadge />}
        action={<TextButton onClick={() => navigate("explore")}>All latest news</TextButton>}
      />
      {lead ? (
        <div className={features.length ? "grid gap-5 lg:grid-cols-[1.45fr_1fr]" : ""}>
          <StoryCard story={lead} variant="lead" headingLevel={3} />
          {features.length > 0 && (
            <div className="grid gap-5 sm:grid-cols-2">
              {features.map((s) => (
                <StoryCard key={s.id} story={s} variant="feature" />
              ))}
            </div>
          )}
        </div>
      ) : (
        <NoLatest />
      )}
      {more.length > 0 && (
        <div className="mt-6 grid gap-x-8 gap-y-5 border-t border-white/[0.07] pt-6 sm:grid-cols-2 lg:grid-cols-3">
          {more.map((s) => (
            <StoryCard key={s.id} story={s} variant="compact" />
          ))}
        </div>
      )}
    </Panel>
  );
}

function BreakingNews() {
  const { navigate, service, data } = usePulse();
  const now = useNow();
  const latest = now
    ? service
        .query()
        .filter((s) => s.publishedAt && now - new Date(s.publishedAt).getTime() < 24 * 3600 * 1000)
        .slice(0, 5)
    : [];
  if (latest.length)
    return (
      <Panel aria-labelledby="breaking-title" className="flex flex-col p-5 sm:p-7">
        <SectionHeader id="breaking-title" eyebrow="Breaking news" title="Latest reports" badge={<DemoBadge>Reported by publishers · last 24 h</DemoBadge>} />
        <p className="-mt-2 mb-4 text-[12.5px] text-wp-muted">As published by each source, newest first. Open a report to read it at the publisher.</p>
        <div className="flex flex-col gap-4">
          {latest.map((s) => (
            <StoryCard key={s.id} story={s} variant="line" />
          ))}
        </div>
      </Panel>
    );
  return (
    <Panel aria-labelledby="breaking-title" className="flex flex-col p-5 sm:p-7">
      <SectionHeader id="breaking-title" eyebrow="Breaking news" title="No live alerts" badge={<DemoBadge>{data.source === "loading" ? "Loading" : data.source === "error" ? "Couldn't load" : data.ingested > 0 ? "Nothing in 24 h" : "Not connected"}</DemoBadge>} />
      <div className="flex flex-1 flex-col justify-between gap-5">
        <p className="max-w-xl text-[14px] leading-relaxed text-wp-fg/70">
          {data.source === "loading"
            ? "Looking for reports from the last 24 hours… "
            : data.source === "error"
            ? "The news service can't be reached, so recent reports couldn't be checked. "
            : data.ingested > 0
            ? "No reports have arrived from live sources in the last 24 hours. "
            : "Breaking news appears here only when reports arrive from live sources, which aren't connected yet. "}
          World Pulse never fills this space with simulated alerts.
        </p>
        <div className="grid gap-2 text-[13px] text-wp-muted sm:grid-cols-3">
          {[
            ["Confirmed", "At least one trusted source"],
            ["Time-stamped", "When it was first reported"],
            ["Linked", "Straight to the publisher"],
          ].map(([a, b]) => (
            <div key={a} className="wp-glass-inset rounded-xl px-3.5 py-3">
              <p className="text-wp-fg/85">{a}</p>
              <p className="text-[12px]">{b}</p>
            </div>
          ))}
        </div>
        <TextButton onClick={() => navigate("my-pulse", { tab: "preferences" })}>Alert preferences</TextButton>
      </div>
    </Panel>
  );
}

function StreakMini() {
  const { navigate } = usePulse();
  const { reads } = usePulseState();
  const { email } = usePulse();
  const today = useToday();
  const readToday = today ? (reads[today]?.length ?? 0) : 0;
  const streak = today ? currentStreak(reads, today) : 0;
  const pct = Math.min(1, readToday / STREAK_RULE.storiesPerDay);
  return (
    <Panel depth={1} aria-labelledby="streak-title" className="flex flex-col p-5 sm:p-7">
      <SectionHeader id="streak-title" eyebrow="My Pulse" title="Pulse Streak" badge={<DemoBadge>{email ? "Synced to your account" : "Saved on this device"}</DemoBadge>} />
      <div className="flex flex-1 items-center gap-6">
        <div className="relative grid size-28 shrink-0 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="44" fill="none" stroke="rgb(245 242 233 / 0.1)" strokeWidth="6" />
            <circle cx="50" cy="50" r="44" fill="none" stroke="#f5f2e9" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${pct * 276.5} 276.5`} />
          </svg>
          <div className="text-center">
            <p className="font-display text-[1.9rem] leading-none font-extrabold tabular-nums">{streak}</p>
            <p className="mt-1 text-[11px] text-wp-muted">{streak === 1 ? "day" : "days"}</p>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-[15px]">
            {readToday >= STREAK_RULE.storiesPerDay ? "Today's goal is complete." : `${readToday} of ${STREAK_RULE.storiesPerDay} stories read today`}
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-wp-muted">
            A day counts when you read {STREAK_RULE.storiesPerDay} different stories for at least {STREAK_RULE.secondsPerStory} seconds each.
          </p>
          <TextButton className="mt-3" onClick={() => navigate("my-pulse")}>
            Open My Pulse
          </TextButton>
        </div>
      </div>
    </Panel>
  );
}

type TrendMode = "worldwide" | "country" | "category" | "emerging" | "discussed";

function Trending() {
  const nothing = useNothing();
  const { service, navigate } = usePulse();
  const [mode, setMode] = useState<TrendMode>("worldwide");
  const [country, setCountry] = useState("IN");
  const [category, setCategory] = useState("space-astronomy");
  const all = useMemo(() => service.query(), [service]);
  const topics = useMemo(() => {
    if (mode === "country") return service.topicCounts(all.filter((s) => s.countries.includes(country)));
    if (mode === "category") return service.topicCounts(service.query({ category }));
    if (mode === "emerging") {
      // Emerging: in today's reports.
      return service.topicCounts(all.filter((s) => s.publishedAt && localDay(new Date(s.publishedAt)) === localDay()));
    }
    const counts = service.topicCounts(all);
    return mode === "discussed" ? [...counts].sort((a, b) => b.count - a.count || b.score - a.score) : counts;
  }, [service, all, mode, country, category]);
  const countriesWithStories = useMemo(() => COUNTRIES.filter((c) => all.some((s) => s.countries.includes(c.code))), [all]);
  const max = Math.max(1, ...topics.slice(0, 10).map((t) => (mode === "discussed" ? t.count : t.score)));

  const MODES: [TrendMode, string][] = [
    ["worldwide", "Worldwide"],
    ["country", "By country"],
    ["category", "By category"],
    ["emerging", "Emerging"],
    ["discussed", "Most covered"],
  ];
  return (
    <Panel aria-labelledby="trending-title" className="p-5 sm:p-7">
      <SectionHeader
        id="trending-title"
        eyebrow="Trending"
        title="Topics with the most weight"
        intro="Ranked from the last three days of stories by significance and impact — not live reader activity."
        badge={<WindowBadge />}
      />
      <div className="flex flex-wrap items-center gap-2">
        {MODES.map(([m, l]) => (
          <Chip key={m} active={mode === m} onClick={() => setMode(m)}>
            {l}
          </Chip>
        ))}
        {mode === "country" && (
          <Select label="Country" value={country} onChange={setCountry} options={countriesWithStories.map((c) => [c.code, c.name])} />
        )}
        {mode === "category" && <Select label="Category" value={category} onChange={setCategory} options={service.taxonomy.top.map((c) => [c.slug, c.name])} />}
      </div>
      <ol className="mt-5 grid gap-x-10 gap-y-1 md:grid-cols-2">
        {topics.slice(0, 10).map((t, i) => (
          <li key={t.topic}>
            <button type="button" onClick={() => navigate("explore", { q: t.topic })} className="group flex w-full items-center gap-4 rounded-lg py-2 text-left">
              <span className="w-5 font-label text-[12px] text-wp-muted tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] group-hover:underline group-hover:underline-offset-4">{t.topic}</span>
                <span aria-hidden className="mt-1.5 block h-[3px] rounded-full bg-white/[0.07]">
                  <span className="block h-full rounded-full bg-wp-fg/70" style={{ width: `${((mode === "discussed" ? t.count : t.score) / max) * 100}%` }} />
                </span>
              </span>
              <span className="text-[12px] text-wp-muted tabular-nums">
                {t.count} {t.count === 1 ? "story" : "stories"}
              </span>
            </button>
          </li>
        ))}
        {topics.length === 0 && <li className="py-3 text-[14px] text-wp-muted">{nothing("Nothing in the last three days for this selection.")}</li>}
      </ol>
    </Panel>
  );
}

export function Select({ label, value, onChange, options, className = "" }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; className?: string }) {
  return (
    <label className={`inline-flex items-center gap-2 text-[12.5px] text-wp-muted ${className}`}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 max-w-[14rem] rounded-full border border-white/15 bg-black px-3 text-[12.5px] text-wp-fg focus:border-wp-fg/50 focus:outline-none"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

function RegionalPulse() {
  const nothing = useNothing();
  const { service, navigate, openStory } = usePulse();
  const regions = service.regions.map((r) => ({ r, stories: service.query({ region: r.id }) })).filter((x) => x.stories.length > 0);
  return (
    <Panel aria-labelledby="regions-title" className="p-5 sm:p-7">
      <SectionHeader id="regions-title" eyebrow="Regional pulse" title="Around the world" badge={<WindowBadge />} />
      {regions.length === 0 && <p className="text-[14px] text-wp-muted">{nothing("No region has news from the last three days.")}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Continents in the latest news. */}
        {regions.map(({ r, stories }) => {
          const top = stories[0];
          return (
            <div key={r.id} className="wp-glass-inset flex flex-col rounded-2xl p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-[17px] font-extrabold">{r.name}</h3>
                <span className="text-[12px] text-wp-muted tabular-nums">{stories.length} latest</span>
              </div>
              <p className="text-[12.5px] text-wp-muted">{r.blurb}</p>
              {top && (
                <button type="button" onClick={() => openStory(top.id)} className="mt-3 text-left text-[14px] leading-snug text-wp-fg/85 hover:underline hover:underline-offset-4">
                  {top.headline}
                  <span className="mt-0.5 block text-[11.5px] text-wp-muted">
                    {top.countries.map(countryName).join(", ")} · {relativeTime(top.publishedAt!)}
                  </span>
                </button>
              )}
              <TextButton className="mt-auto pt-3" onClick={() => navigate("explore", { region: r.id })}>
                {r.name} stories
              </TextButton>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function CategorySpotlight() {
  const nothing = useNothing();
  const { service, navigate } = usePulse();
  const counts = useMemo(() => service.categoryCounts(), [service]);
  return (
    <Panel aria-labelledby="cats-title" className="p-5 sm:p-7">
      <SectionHeader id="cats-title" eyebrow="Categories" title="Browse by subject" badge={<WindowBadge />} action={<TextButton onClick={() => navigate("categories")}>All categories</TextButton>} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
        {service.taxonomy.top.map((c) => (
          <a key={c.slug} href={href("categories", { c: c.slug })} className="wp-glass-inset group rounded-xl px-3.5 py-3">
            <span className="block text-[13.5px] leading-snug text-wp-fg/90">{c.name}</span>
            <span className="text-[11.5px] text-wp-muted tabular-nums">{counts.get(c.slug) ? `${counts.get(c.slug)} latest` : nothing("No latest news")}</span>
          </a>
        ))}
      </div>
    </Panel>
  );
}

/** Older news isn't listed on the dashboard: it is found by date, headline or topic. */
function ArchiveTeaser() {
  const { navigate } = usePulse();
  const years = useFacets().value?.years;
  return (
    <Panel depth={1} aria-labelledby="archive-teaser" className="flex flex-col p-5 sm:p-7">
      <SectionHeader id="archive-teaser" eyebrow="Historical archive" title="Looking for older news?" />
      <OldNewsSearch onSearch={(q) => navigate("archive", { q })} />
      <p className="mt-3 text-[13px] leading-relaxed text-wp-muted">
        The dashboard shows the last three days only. {years?.length ? `Everything from ${years[years.length - 1].year} to ${years[0].year}` : "Everything older"} is one search away.
      </p>
      <TextButton className="mt-auto self-start pt-5" onClick={() => navigate("archive")}>
        Search by date
      </TextButton>
    </Panel>
  );
}

/** Search box for older news: a date, a headline or any words. */
export function OldNewsSearch({ value = "", onSearch }: { value?: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [was, setWas] = useState(value);
  if (value !== was) {
    setWas(value);
    setText(value);
  }
  return (
    <form
      role="search"
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSearch(text.trim());
      }}
    >
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-wp-muted" />
      <input
        type="search"
        aria-label="Search older news by date, headline or topic"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!e.target.value && value) onSearch("");
        }}
        placeholder="26 December 2004, a headline, a topic..."
        className="h-11 w-full rounded-full border border-white/15 bg-black/70 pr-24 pl-11 text-[14px] placeholder:text-wp-muted focus:border-wp-fg/50 focus:outline-none"
      />
      <button type="submit" className="absolute top-1.5 right-1.5 bottom-1.5 rounded-full bg-wp-fg px-4 text-[13px] font-semibold text-black hover:bg-white">
        Search
      </button>
    </form>
  );
}

function IntelligenceTeaser() {
  const nothing = useNothing();
  const { service, navigate } = usePulse();
  return (
    <Panel depth={1} aria-labelledby="intel-teaser" className="flex flex-col p-5 sm:p-7">
      <SectionHeader id="intel-teaser" eyebrow="Intelligence" title="Events, explained" badge={<WindowBadge />} />
      <ul className="flex flex-col divide-y divide-white/[0.07]">
        {service.latestEvents().slice(0, 5).map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => navigate("intelligence", { event: e.id })} className="group flex w-full items-center justify-between gap-4 py-3 text-left">
              <span>
                <span className="block text-[14.5px] font-semibold group-hover:underline group-hover:underline-offset-4">{e.title}</span>
                <span className="text-[12px] text-wp-muted">
                  {service.taxonomy.name(e.category, true)} · {e.timeline.length} milestones · {formatFuzzy(e.timeline[0].date)}–{formatFuzzy(e.timeline[e.timeline.length - 1].date)}
                </span>
              </span>
              <Icon name="arrow" className="size-4 shrink-0 text-wp-muted" />
            </button>
          </li>
        ))}
        {service.latestEvents().length === 0 && <li className="py-3 text-[14px] text-wp-muted">{nothing("No tracked event has news from the last three days. Search for an event by name to open it.")}</li>}
      </ul>
      <TextButton className="mt-auto self-start pt-5" onClick={() => navigate("intelligence")}>
        Open Intelligence
      </TextButton>
    </Panel>
  );
}
