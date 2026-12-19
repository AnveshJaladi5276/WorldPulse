"use client";

import { useMemo, useState } from "react";
import { countryName } from "@/lib/pulse/data/geography";
import { formatFuzzy } from "@/lib/pulse/dates";
import type { Story } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { GlobalSearch } from "../shell/GlobalSearch";
import { NoLatest, WindowBadge } from "../ui/archive";
import { Icon } from "../ui/Icon";
import { Panel, relativeTime, SectionHeader, StoryCard, TextButton } from "../ui/primitives";

/**
 * The homepage: Earth with the search, then the latest news. A section with nothing to show is left
 * out, so a quiet day has one message (in the latest news) instead of one per section.
 */
export function HomeView({ webgl }: { webgl: boolean }) {
  return (
    <>
      <Hero webgl={webgl} />
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-3 pb-24 sm:px-8">
        <LatestNews />
        <RegionalPulse />
        <CoveredTopics />
        <Events />
      </div>
    </>
  );
}

function Hero({ webgl }: { webgl: boolean }) {
  return (
    <section id="top" className="relative flex min-h-[calc(100svh-6.5rem)] flex-col items-center px-5 pt-[clamp(2.5rem,9vh,6rem)] text-center">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(ellipse_60%_55%_at_50%_28%,rgb(0_0_0/0.72),transparent_75%)]" />
      <p className="relative font-label text-[12px] tracking-[0.34em] text-wp-muted uppercase">The world. Connected.</p>
      <h1 className="relative mt-4 font-display text-[clamp(2.4rem,7vw,5.6rem)] leading-[0.92] font-black tracking-[-0.01em] uppercase">The world, right now.</h1>
      <p className="relative mt-4 text-[clamp(0.95rem,1.4vw,1.15rem)] text-wp-fg/75">The World, In Every Pulse.</p>
      <div data-hero-search className="pointer-events-auto relative z-20 mt-8 w-full max-w-2xl">
        <GlobalSearch />
      </div>
      <div className="relative mt-auto mb-6 flex flex-col items-center gap-3">
        {webgl && (
          <p className="font-label text-[12px] tracking-[0.3em] text-wp-muted uppercase">
            Drag to turn Earth<span className="hidden sm:inline"> · ctrl + scroll or pinch to zoom</span>
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            document.getElementById("latest")?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
            document.getElementById("headlines-title")?.focus({ preventScroll: true });
          }}
          className="wp-touch wp-glass-bar pointer-events-auto inline-flex items-center gap-2 rounded-full px-4 py-2 text-[12.5px] text-wp-fg/80 transition-colors hover:border-[rgb(245_242_233/0.3)] hover:text-wp-fg">
          Latest news <Icon name="arrow" className="size-3.5 rotate-90" />
        </button>
      </div>
    </section>
  );
}

function LatestNews() {
  const { service, navigate } = usePulse();
  const { lead, features, more } = useMemo(() => {
    const recent = service.query();
    const lead = recent.find((s) => s.image && s.significance >= 4) ?? (recent[0] as Story | undefined);
    const rest = recent.filter((s) => s !== lead);
    const features = rest.slice(0, 4);
    const more = rest.slice(4, 10);
    return { lead, features, more };
  }, [service]);
  return (
    <Panel depth={3} id="latest" aria-labelledby="headlines-title" className="scroll-mt-20 p-4 sm:p-7">
      <SectionHeader
        id="headlines-title"
        eyebrow="Latest news"
        title="The last three days"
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

/** The topics named by most of the latest stories. A count, not a trend: nothing here measures change. */
function CoveredTopics() {
  const { service, navigate } = usePulse();
  const topics = useMemo(() => service.topicCounts(service.query()).filter((t) => t.count > 1).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic)).slice(0, 10), [service]);
  if (topics.length < 3) return null;
  return (
    <Panel aria-labelledby="topics-title" className="p-5 sm:p-7">
      <SectionHeader id="topics-title" eyebrow="Topics" title="Most covered topics" intro="How many of the latest stories name each topic." badge={<></>} />
      <ol className="grid gap-x-10 gap-y-1 md:grid-cols-2">
        {topics.map((t, i) => (
          <li key={t.topic}>
            <button type="button" onClick={() => navigate("explore", { q: t.topic })} className="group flex w-full items-center gap-4 rounded-lg py-2 text-left">
              <span className="w-5 font-label text-[12px] text-wp-muted tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[14.5px] group-hover:underline group-hover:underline-offset-4">{t.topic}</span>
              <span className="text-[12px] text-wp-muted tabular-nums">
                {t.count} {t.count === 1 ? "story" : "stories"}
              </span>
            </button>
          </li>
        ))}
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
        className="wp-touch h-8 max-w-[14rem] rounded-full border border-white/15 bg-black px-3 text-[12.5px] text-wp-fg focus:border-wp-fg/50 focus:outline-none"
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
  const regions = service.regions.map((r) => ({ r, stories: service.query({ region: r.id }) })).filter((x) => x.stories.length > 0);
  if (!regions.length) return null;
  return (
    <Panel aria-labelledby="regions-title" className="p-5 sm:p-7">
      <SectionHeader id="regions-title" eyebrow="Regional pulse" title="Around the world" badge={<></>} />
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
                  <span className="mt-0.5 block text-[12px] text-wp-muted">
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
      <button type="submit" className="absolute top-1.5 right-1.5 bottom-1.5 rounded-full bg-wp-fg max-sm:inset-y-0 max-sm:right-0 px-4 text-[13px] font-semibold text-black hover:bg-white">
        Search
      </button>
    </form>
  );
}

/** The tracked events, those in the latest news first. They have their own history, so they are here on quiet days too. */
function Events() {
  const { service, navigate } = usePulse();
  const events = [...service.events()];
  if (!events.length) return null;
  const inNews = new Set(service.latestEvents().map((e) => e.id));
  events.sort((a, b) => Number(inNews.has(b.id)) - Number(inNews.has(a.id)));
  return (
    <Panel depth={1} aria-labelledby="events-title" className="p-5 sm:p-7">
      <SectionHeader
        id="events-title"
        eyebrow="Intelligence"
        title="Events, explained"
        intro="Timelines, context and sources for the events World Pulse tracks."
        badge={<></>}
        action={<TextButton onClick={() => navigate("intelligence")}>All events</TextButton>}
      />
      <ul className="grid gap-x-10 md:grid-cols-2">
        {events.slice(0, 6).map((e) => (
          <li key={e.id} className="border-t border-white/[0.07]">
            <button type="button" onClick={() => navigate("intelligence", { event: e.id })} className="group flex w-full items-center justify-between gap-4 py-3.5 text-left">
              <span>
                <span className="block text-[15px] font-semibold group-hover:underline group-hover:underline-offset-4">{e.title}</span>
                <span className="text-[12.5px] text-wp-muted">
                  {inNews.has(e.id) ? "In the latest news · " : ""}
                  {service.taxonomy.name(e.category, true)} · {formatFuzzy(e.timeline[0].date)} – {formatFuzzy(e.timeline[e.timeline.length - 1].date)}
                </span>
              </span>
              <Icon name="arrow" className="size-4 shrink-0 text-wp-muted" />
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
