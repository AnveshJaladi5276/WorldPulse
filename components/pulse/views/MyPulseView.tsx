"use client";

import { COUNTRIES, countryName } from "@/lib/pulse/data/geography";
import { pulseActions, usePulseState } from "@/lib/pulse/store";
import { currentStreak, longestStreak, STREAK_RULE, totalRead, week } from "@/lib/pulse/streak";
import { useStories } from "@/lib/pulse/archive";
import type { Story } from "@/lib/pulse/types";
import { useToday } from "../clock";
import { usePulse, useTaxonomy } from "../PulseProvider";
import { NotificationPreferences } from "../shell/NotificationsPanel";
import { Message, WindowBadge } from "../ui/archive";
import { Icon } from "../ui/Icon";
import { Chip, DemoBadge, Panel, StoryCard } from "../ui/primitives";
import { followedCategory } from "./CategoriesView";
import { ViewShell } from "./ExploreView";
import { Select } from "./HomeView";

const TABS = [
  ["overview", "Overview"],
  ["saved", "Saved"],
  ["history", "History"],
  ["following", "Following"],
  ["preferences", "Preferences"],
] as const;

export function MyPulseView() {
  const { route, setParams, email } = usePulse();
  const { syncError, ready } = usePulseState();
  const tab = TABS.some(([t]) => t === route.params.tab) ? route.params.tab : "overview";
  return (
    <ViewShell
      eyebrow="My Pulse"
      title="Your world"
      intro="Saved stories, reading history, what you follow and your reading streak."
      badge={<DemoBadge>{email ? `Synced to ${email}` : "Stored on this device until accounts are connected"}</DemoBadge>}
    >
      {syncError && (
        <Panel as="div" className="flex flex-wrap items-center justify-between gap-3 border-white/20 px-5 py-3 text-[13px]" role="status">
          Couldn&apos;t reach your account — changes may not be saved.
          <button type="button" onClick={() => pulseActions.retrySync()} className="underline underline-offset-2">
            Try again
          </button>
        </Panel>
      )}
      {email && !ready && <p className="px-2 text-[13px] text-wp-muted">Loading your Pulse…</p>}
      <Panel as="div" className="p-2">
        <div role="tablist" aria-label="My Pulse" className="flex gap-1 overflow-x-auto">
          {TABS.map(([t, l]) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setParams(t === "overview" ? {} : { tab: t })}
              className="shrink-0 rounded-xl px-4 py-2 text-[13.5px] text-wp-fg/65 hover:text-wp-fg aria-selected:bg-white/[0.09] aria-selected:text-wp-fg"
            >
              {l}
            </button>
          ))}
        </div>
      </Panel>
      {tab === "overview" && <Overview />}
      {tab === "saved" && <Saved />}
      {tab === "history" && <History />}
      {tab === "following" && <Following />}
      {tab === "preferences" && (
        <Panel className="p-5 sm:p-7" aria-labelledby="prefs-title">
          <h2 id="prefs-title" className="font-display text-[1.3rem] font-extrabold">
            Notification preferences
          </h2>
          <p className="mt-1 mb-3 text-[13px] text-wp-muted">Choose what you&apos;ll be alerted about once live sources are connected. No alerts are sent in this preview.</p>
          <NotificationPreferences />
        </Panel>
      )}
    </ViewShell>
  );
}

function Overview() {
  const { reads, saved, follows } = usePulseState();
  const today = useToday();
  if (!today) return null;
  const streak = currentStreak(reads, today);
  const days = week(reads, today);
  const readToday = reads[today]?.length ?? 0;
  const stats: [string, number][] = [
    ["Current streak", streak],
    ["Longest streak", longestStreak(reads)],
    ["Stories read", totalRead(reads)],
    ["Saved", saved.length],
    ["Following", follows.categories.length + follows.countries.length + follows.topics.length],
  ];
  return (
    <>
      <Panel className="p-5 sm:p-7" aria-labelledby="progress-title">
        <h2 id="progress-title" className="font-display text-[1.3rem] font-extrabold">
          Today&apos;s progress
        </h2>
        <p className="mt-1 text-[13px] text-wp-muted">
          Read {STREAK_RULE.storiesPerDay} different stories for at least {STREAK_RULE.secondsPerStory} seconds each to keep your streak. Only time with a story open and this tab visible counts.
        </p>
        <div className="mt-5 flex items-center gap-3" aria-label={`${readToday} of ${STREAK_RULE.storiesPerDay} stories read today`}>
          {Array.from({ length: STREAK_RULE.storiesPerDay }, (_, i) => (
            <span key={i} className={`h-2 flex-1 rounded-full ${i < readToday ? "bg-wp-fg" : "bg-white/[0.08]"}`} />
          ))}
          <span className="w-14 text-right text-[13px] tabular-nums">
            {Math.min(readToday, STREAK_RULE.storiesPerDay)}/{STREAK_RULE.storiesPerDay}
          </span>
        </div>
        <ol className="mt-6 grid grid-cols-7 gap-2" aria-label="Last seven days">
          {days.map((d) => (
            <li key={d.day} className="flex flex-col items-center gap-1.5">
              <span
                className={`grid size-9 place-items-center rounded-full border text-[12px] tabular-nums ${d.complete ? "border-wp-fg bg-wp-fg text-black" : d.read ? "border-white/40" : "border-white/10 text-wp-muted"}`}
                title={`${d.read} read`}
              >
                {d.complete ? <Icon name="flame" className="size-4" /> : d.read}
              </span>
              <span className="text-[11px] text-wp-muted">{new Date(`${d.day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</span>
            </li>
          ))}
        </ol>
      </Panel>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([l, v]) => (
          <Panel as="div" key={l} depth={1} floatKey={l} className="px-4 py-4">
            <dt className="text-[12px] text-wp-muted">{l}</dt>
            <dd className="mt-1 font-display text-[1.6rem] font-extrabold tabular-nums">{v}</dd>
          </Panel>
        ))}
      </dl>
      <Recommended />
    </>
  );
}

/** "For you": latest stories in followed categories/countries/topics that you haven't opened. */
function Recommended() {
  const { service, navigate } = usePulse();
  const { follows, history } = usePulseState();
  const seen = new Set(history.map((h) => h.id));
  const picks = service
    .query({ sort: "significance" })
    .filter((s) => !seen.has(s.id))
    .filter(
      (s) =>
        follows.categories.some((f) => service.taxonomy.ofStory(s).has(service.taxonomy.resolve(f) ?? f)) ||
        s.countries.some((c) => follows.countries.includes(c)) ||
        (s.eventId && follows.topics.includes(service.event(s.eventId)?.title ?? "")) ||
        s.topics.some((t) => follows.topics.includes(t)),
    )
    .slice(0, 4);
  const following = follows.categories.length + follows.countries.length + follows.topics.length > 0;
  return (
    <Panel depth={3} className="p-5 sm:p-7" aria-labelledby="foryou-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="foryou-title" className="font-display text-[1.3rem] font-extrabold">
          For you
        </h2>
        <WindowBadge />
      </div>
      {picks.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {picks.map((s) => (
            <StoryCard key={s.id} story={s} variant="feature" />
          ))}
        </div>
      ) : following ? (
        <p className="text-[14px] text-wp-muted">Nothing new in the last three days for what you follow.</p>
      ) : (
        <p className="text-[14px] text-wp-muted">
          Follow{" "}
          <button type="button" onClick={() => navigate("categories")} className="underline underline-offset-2 hover:text-wp-fg">
            categories
          </button>{" "}
          or countries to get recommendations here.
        </p>
      )}
    </Panel>
  );
}

/** Saved and opened stories can be of any age: the ones not in the latest news are fetched by id. */
function StoryList({ entries, empty }: { entries: { id: string; at: number }[]; empty: React.ReactNode }) {
  const { stories, loading, failed, retry } = useStories(entries.map((x) => x.id));
  const items = entries.flatMap(({ id, at }) => (stories.has(id) ? [{ s: stories.get(id) as Story, at }] : []));
  if (failed && !items.length)
    return (
      <Message title="These stories couldn't be loaded." hint="Your list is safe; the news service can't be reached.">
        <button type="button" onClick={retry} className="rounded-full bg-wp-fg px-5 py-2 text-[13px] font-semibold text-black hover:bg-white">
          Try again
        </button>
      </Message>
    );
  if (loading && !items.length) return <Message title="Loading…" />;
  if (!items.length) return <p className="py-8 text-center text-[14px] text-wp-muted">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-white/[0.07]">
      {items.map(({ s, at }) => (
        <li key={s.id} className="py-4">
          <StoryCard story={s} variant="compact" headingLevel={2} />
          <p className="mt-1.5 pl-[98px] text-[11.5px] text-wp-muted">{new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p>
        </li>
      ))}
    </ul>
  );
}

function Saved() {
  const { saved } = usePulseState();
  return (
    <Panel className="p-5 sm:p-7" aria-label="Saved stories">
      <p className="mb-2 text-[13px] text-wp-muted">{saved.length} saved</p>
      <StoryList entries={saved} empty="Nothing saved yet. Use the bookmark on any story to keep it here." />
    </Panel>
  );
}

function History() {
  const { history } = usePulseState();
  return (
    <Panel className="p-5 sm:p-7" aria-label="Reading history">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[13px] text-wp-muted">Stories you opened, most recent first</p>
        {history.length > 0 && (
          <button type="button" onClick={() => pulseActions.clearHistory()} className="text-[12.5px] text-wp-muted underline underline-offset-2 hover:text-wp-fg">
            Clear history
          </button>
        )}
      </div>
      <StoryList entries={history} empty="No reading history yet." />
    </Panel>
  );
}

function Following() {
  const { follows } = usePulseState();
  const tax = useTaxonomy();
  const addable = COUNTRIES.filter((c) => !follows.countries.includes(c.code));
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Panel depth={1} className="p-5 sm:p-6" aria-labelledby="f-cats">
        <h2 id="f-cats" className="mb-3 text-[15px] font-semibold">
          Categories
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {tax.top.map((c) => {
            const stored = followedCategory(follows.categories, c.slug, tax);
            return (
              <Chip key={c.slug} active={stored !== undefined} onClick={() => pulseActions.toggleFollow("categories", stored ?? c.slug)}>
                {c.short}
              </Chip>
            );
          })}
        </div>
      </Panel>
      <Panel depth={1} className="p-5 sm:p-6" aria-labelledby="f-countries">
        <h2 id="f-countries" className="mb-3 text-[15px] font-semibold">
          Countries
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {follows.countries.map((c) => (
            <Chip key={c} active onClick={() => pulseActions.toggleFollow("countries", c)} title="Unfollow">
              {countryName(c)} ×
            </Chip>
          ))}
          {!follows.countries.length && <p className="text-[13px] text-wp-muted">No countries yet.</p>}
        </div>
        <div className="mt-4">
          <Select label="Follow a country" value="" onChange={(v) => v && pulseActions.toggleFollow("countries", v)} options={[["", "Follow a country…"], ...addable.map((c) => [c.code, c.name] as [string, string])]} />
        </div>
      </Panel>
      <Panel depth={1} className="p-5 sm:p-6" aria-labelledby="f-topics">
        <h2 id="f-topics" className="mb-3 text-[15px] font-semibold">
          Topics & events
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {follows.topics.map((t) => (
            <Chip key={t} active onClick={() => pulseActions.toggleFollow("topics", t)} title="Unfollow">
              {t} ×
            </Chip>
          ))}
          {!follows.topics.length && <p className="text-[13px] text-wp-muted">Follow an event from Intelligence to see it here.</p>}
        </div>
      </Panel>
    </div>
  );
}
