"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { COUNTRIES, countryName } from "@/lib/pulse/data/geography";
import { formatFuzzy, localDay, monthName } from "@/lib/pulse/dates";
import { usePulseState } from "@/lib/pulse/store";
import { currentStreak, STREAK_RULE } from "@/lib/pulse/streak";
import { href, usePulse } from "../PulseProvider";
import { GlobalSearch } from "../shell/GlobalSearch";
import { Icon } from "../ui/Icon";
import { Chip, DemoBadge, Panel, SectionHeader, StoryCard, TextButton } from "../ui/primitives";

const noop = () => () => {};
/** Current time on the client, refreshed each minute (null while server-rendering). */
let nowCache = 0;
function subscribeMinute(cb: () => void) {
  const id = window.setInterval(cb, 60_000);
  return () => window.clearInterval(id);
}
export function useNow(): number | null {
  return useSyncExternalStore(
    subscribeMinute,
    () => {
      const t = Math.floor(Date.now() / 60_000) * 60_000;
      if (t !== nowCache) nowCache = t;
      return nowCache;
    },
    () => null,
  );
}

/** Today's local date, only on the client (the server can't know the reader's day). */
export function useToday(): string | null {
  return useSyncExternalStore(noop, () => localDay(), () => null);
}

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
  const s = service.snapshot();
  const stats: [string, string][] = [
    [String(s.stories), "Stories"],
    [String(s.events), "Tracked events"],
    [String(s.countries), "Countries"],
    [String(s.continents), "Continents"],
    [String(s.categories), "Categories"],
    [`${s.firstYear}–${s.lastYear}`, "Years covered"],
  ];
  return (
    <Panel depth={3} id="snapshot" aria-labelledby="snapshot-title" className="scroll-mt-20 p-5 sm:p-7">
      <SectionHeader
        id="snapshot-title"
        eyebrow="Global snapshot"
        title="What's in World Pulse"
        intro={
          data.ingested > 0
            ? `${data.curated} curated historical records (demonstration data) and ${data.ingested} reports collected from publishers. Counts of what World Pulse holds — not global statistics.`
            : "Counts of the curated demonstration dataset — not live global statistics."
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
    const recent = service.query({ limit: 24 });
    const lead = recent.find((s) => s.image && s.significance >= 4) ?? recent[0];
    const rest = recent.filter((s) => s.id !== lead.id);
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
        intro="Real past events, newest first. Each links to its original sources."
        action={<TextButton onClick={() => navigate("explore")}>All stories</TextButton>}
      />
      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <StoryCard story={lead} variant="lead" headingLevel={3} />
        <div className="grid gap-5 sm:grid-cols-2">
          {features.map((s) => (
            <StoryCard key={s.id} story={s} variant="feature" />
          ))}
        </div>
      </div>
      <div className="mt-6 grid gap-x-8 gap-y-5 border-t border-white/[0.07] pt-6 sm:grid-cols-2 lg:grid-cols-3">
        {more.map((s) => (
          <StoryCard key={s.id} story={s} variant="compact" />
        ))}
      </div>
    </Panel>
  );
}

function BreakingNews() {
  const { navigate, service, data } = usePulse();
  const now = useNow();
  const latest = now
    ? service
        .query({ sort: "newest", limit: 200 })
        .filter((s) => s.publishedAt && now - new Date(s.publishedAt).getTime() < 24 * 3600 * 1000)
        .sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!))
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
      <SectionHeader id="breaking-title" eyebrow="Breaking news" title="No live alerts" badge={<DemoBadge>{data.ingested > 0 ? "Nothing in 24 h" : "Not connected"}</DemoBadge>} />
      <div className="flex flex-1 flex-col justify-between gap-5">
        <p className="max-w-xl text-[14px] leading-relaxed text-wp-fg/70">
          {data.ingested > 0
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
  const { service, navigate, data } = usePulse();
  const [mode, setMode] = useState<TrendMode>("worldwide");
  const [country, setCountry] = useState("IN");
  const [category, setCategory] = useState("space-astronomy");
  const all = useMemo(() => service.query(), [service]);
  const topics = useMemo(() => {
    if (mode === "country") return service.topicCounts(all.filter((s) => s.countries.includes(country)));
    if (mode === "category") return service.topicCounts(service.query({ category }));
    if (mode === "emerging") {
      const newest = Number(all[0].date.value.slice(0, 4));
      return service.topicCounts(all.filter((s) => Number(s.date.value.slice(0, 4)) >= newest - 2));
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
        intro="Ranked from the stories in World Pulse by significance and impact — not live reader activity."
        badge={<DemoBadge>{data.ingested > 0 ? "Computed from stored stories" : "Computed from demo data"}</DemoBadge>}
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
        {topics.length === 0 && <li className="py-3 text-[14px] text-wp-muted">No stories for this selection yet.</li>}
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
  const { service, navigate, openStory } = usePulse();
  return (
    <Panel aria-labelledby="regions-title" className="p-5 sm:p-7">
      <SectionHeader id="regions-title" eyebrow="Regional pulse" title="Around the world" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Continents with stories (the collection has none in Antarctica yet). */}
        {service.regions.filter((r) => service.query({ region: r.id, limit: 1 }).length > 0).map((r) => {
          const stories = service.query({ region: r.id });
          const top = stories[0];
          return (
            <div key={r.id} className="wp-glass-inset flex flex-col rounded-2xl p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-[17px] font-extrabold">{r.name}</h3>
                <span className="text-[12px] text-wp-muted tabular-nums">{stories.length} stories</span>
              </div>
              <p className="text-[12.5px] text-wp-muted">{r.blurb}</p>
              {top && (
                <button type="button" onClick={() => openStory(top.id)} className="mt-3 text-left text-[14px] leading-snug text-wp-fg/85 hover:underline hover:underline-offset-4">
                  {top.headline}
                  <span className="mt-0.5 block text-[11.5px] text-wp-muted">
                    {top.countries.map(countryName).join(", ")} · {formatFuzzy(top.date)}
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
  const { service, navigate } = usePulse();
  const counts = useMemo(() => service.categoryCounts(), [service]);
  return (
    <Panel aria-labelledby="cats-title" className="p-5 sm:p-7">
      <SectionHeader id="cats-title" eyebrow="Categories" title="Browse by subject" action={<TextButton onClick={() => navigate("categories")}>All categories</TextButton>} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
        {service.taxonomy.top.map((c) => (
          <a key={c.slug} href={href("categories", { c: c.slug })} className="wp-glass-inset group rounded-xl px-3.5 py-3">
            <span className="block text-[13.5px] leading-snug text-wp-fg/90">{c.name}</span>
            <span className="text-[11.5px] text-wp-muted tabular-nums">{counts.get(c.slug) ? `${counts.get(c.slug)} stories` : "No stories yet"}</span>
          </a>
        ))}
      </div>
    </Panel>
  );
}

function ArchiveTeaser() {
  const { service, navigate } = usePulse();
  const today = useToday();
  const month = today ? Number(today.slice(5, 7)) : 1;
  const day = today ? Number(today.slice(8, 10)) : 1;
  const onDay = today ? service.onThisDay(month, day) : [];
  const inMonth = today ? service.thisMonthInHistory(month).slice(0, 4) : [];
  const list = onDay.length ? onDay : inMonth;
  return (
    <Panel depth={1} aria-labelledby="archive-teaser" className="flex flex-col p-5 sm:p-7">
      <SectionHeader id="archive-teaser" eyebrow="Historical archive" title={onDay.length ? "On this day" : `${today ? monthName(month) : "This month"} in history`} />
      <div className="flex flex-col gap-4">
        {list.map((s) => (
          <StoryCard key={s.id} story={s} variant="line" />
        ))}
        {today && list.length === 0 && <p className="text-[14px] text-wp-muted">Nothing from this month in the demo archive yet.</p>}
      </div>
      <TextButton className="mt-auto self-start pt-5" onClick={() => navigate("archive")}>
        Open the archive
      </TextButton>
    </Panel>
  );
}

function IntelligenceTeaser() {
  const { service, navigate } = usePulse();
  return (
    <Panel depth={1} aria-labelledby="intel-teaser" className="flex flex-col p-5 sm:p-7">
      <SectionHeader id="intel-teaser" eyebrow="Intelligence" title="Events, explained" />
      <ul className="flex flex-col divide-y divide-white/[0.07]">
        {service.events().slice(0, 5).map((e) => (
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
      </ul>
      <TextButton className="mt-auto self-start pt-5" onClick={() => navigate("intelligence")}>
        Open Intelligence
      </TextButton>
    </Panel>
  );
}
