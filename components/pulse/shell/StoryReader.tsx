"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRelated, useStories } from "@/lib/pulse/archive";
import { countryName } from "@/lib/pulse/data/geography";
import { formatRange, localDay } from "@/lib/pulse/dates";
import { originalLink } from "@/lib/pulse/sources";
import { pulseActions, storeMode, usePulseState } from "@/lib/pulse/store";
import { STREAK_RULE } from "@/lib/pulse/streak";
import type { Story } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { Message } from "../ui/archive";
import { Icon } from "../ui/Icon";
import { DemoBadge, imageFor, SaveButton, StoryCard, StoryImage } from "../ui/primitives";
import { BackgroundReading, ImageCredits, OriginalSources } from "./StorySources";

/**
 * Story reader drawer. Shows our short summary and links out to the original sources (no article
 * text is reproduced). Reading time only counts while this drawer is open AND the tab is visible;
 * after 10 s the story counts once toward today's streak.
 */
export function StoryReader() {
  const { storyId, service, closeStory, returnFocus } = usePulse();
  // Once the reader is closed, the keyboard is back where the story was opened from.
  const open = storyId !== null;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) returnFocus();
    wasOpen.current = open;
  }, [open, returnFocus]);
  const inFeed = storyId ? service.story(storyId) : undefined;
  // An older story (from a search, a saved list or a link) is fetched by its id.
  const { stories, loading, failed, retry } = useStories(storyId && !inFeed ? [storyId] : []);
  const story = inFeed ?? (storyId ? stories.get(storyId) : undefined);
  if (!storyId) return null;
  if (!story)
    return (
      <Drawer onClose={closeStory} label="Story" className="pt-24">
          <Message title={loading ? "Opening the story…" : failed ? "The story couldn't be loaded." : "This story isn't in World Pulse."} hint={failed ? "The news service can't be reached." : undefined}>
            {failed && (
              <button type="button" onClick={retry} className="rounded-full bg-wp-fg px-5 py-2 text-[13px] font-semibold text-black hover:bg-white">
                Try again
              </button>
            )}
            <button type="button" onClick={closeStory} className="rounded-full border border-white/20 px-5 py-2 text-[13px] hover:border-white/40">
              Close
            </button>
          </Message>
      </Drawer>
    );
  return <Reader key={story.id} story={story} onClose={closeStory} />;
}

/** The dialog around a story. The page behind it is inert (DashboardApp), so the keyboard stays inside. */
function Drawer({ onClose, label, labelledBy, className = "", children }: { onClose: () => void; label?: string; labelledBy?: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const html = document.documentElement;
    html.style.setProperty("overflow", "hidden");
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.removeProperty("overflow");
    };
  }, [onClose]);
  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex justify-end" role="presentation">
      <button type="button" aria-hidden tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" />
      <article
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        className={`relative flex h-full w-full max-w-[40rem] flex-col overflow-y-auto border-l border-white/[0.08] bg-[#060606] shadow-2xl ${className}`}
      >
        {children}
      </article>
    </div>
  );
}

function Reader({ story, onClose }: { story: Story; onClose: () => void }) {
  const { service, navigate } = usePulse();
  const { reads } = usePulseState();
  const counted = (reads[localDay()] ?? []).includes(story.id);
  const [seconds, setSeconds] = useState(0);
  const event = story.eventId ? service.event(story.eventId) : undefined;
  // Beside a latest story, only other latest news; an older one was searched for, so the archive's.
  const recent = service.story(story.id) !== undefined;
  const older = useRelated(recent ? null : story.id);
  const related = recent ? service.related(story, 4) : older;
  const original = originalLink(story);

  // Active, visible reading time. The opening is recorded at once (history); the story counts
  // toward the streak only after enough visible seconds, and in account mode the server checks it.
  const [failed, setFailed] = useState(false);
  const countedAtOpen = useRef(counted);
  useEffect(() => {
    const finish = pulseActions.beginReading(story.id);
    if (countedAtOpen.current) return;
    // Account mode asks for one extra second so the server's own clock has surely passed 10 s.
    const needed = STREAK_RULE.secondsPerStory + (storeMode() === "account" ? 1 : 0);
    let active = 0;
    let done = false;
    const tick = window.setInterval(() => {
      if (done || document.visibilityState !== "visible") return;
      active += 1;
      setSeconds(active);
      if (active >= needed) {
        done = true;
        window.clearInterval(tick);
        void finish(active).then((ok) => setFailed(!ok));
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [story.id]);

  return (
    <Drawer onClose={onClose} labelledBy="reader-title">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/[0.07] bg-[#060606]/95 px-5 py-3 backdrop-blur">
          <DemoBadge>{story.origin === "ingested" ? "Report from a publisher" : "Curated archive · demonstration data"}</DemoBadge>
          <div className="flex items-center gap-2">
            <SaveButton id={story.id} />
            <button type="button" onClick={onClose} aria-label="Close" className="wp-touch grid size-8 place-items-center rounded-full border border-white/12 text-wp-fg/75 hover:border-white/35 hover:text-wp-fg">
              <Icon name="close" className="size-4" />
            </button>
          </div>
        </div>

        {imageFor(story) && <StoryImage story={story} sizes="(min-width: 640px) 640px, 100vw" className="aspect-[16/9] shrink-0" />}

        <div className="flex flex-col gap-5 px-5 pt-5 pb-10 sm:px-7">
          <div>
            <p className="font-label text-[12px] tracking-[0.16em] text-wp-fg/80 uppercase">
              {service.taxonomy.name(story.category)} · {story.countries.map(countryName).join(", ")}
            </p>
            <h2 id="reader-title" className="mt-2 font-display text-[clamp(1.5rem,3.4vw,2.1rem)] leading-[1.08] font-extrabold tracking-[-0.01em]">
              {story.headline}
            </h2>
            <p className="mt-2 text-[13px] text-wp-muted">
              {story.publishedAt ? (
                <>
                  Published <time dateTime={story.publishedAt}>{new Date(story.publishedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>
                  {story.author ? ` · ${story.author}` : ""}
                  {story.eventDated && (
                    <>
                      {" "}
                      · Event date: <time dateTime={story.date.value}>{formatRange(story.date, story.endDate)}</time>
                    </>
                  )}
                </>
              ) : (
                <>
                  Event date: <time dateTime={story.date.value}>{formatRange(story.date, story.endDate)}</time>
                </>
              )}
            </p>
          </div>

          <p className="text-[16px] leading-relaxed text-wp-fg/85">{story.summary}</p>
          <p className="text-[12.5px] leading-relaxed text-wp-muted">
            {story.origin === "ingested"
              ? "A short excerpt supplied by the publisher's feed. Read the full report at the source below."
              : "This is a short World Pulse summary written for the demo. Follow the sources below for the full account."}
          </p>

          {original && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={original.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-wp-fg px-5 py-2.5 text-[13.5px] font-semibold text-black hover:bg-white"
              >
                Read the original at {original.publisher}
                <Icon name="external" className="size-3.5" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              <a href={original.site} target="_blank" rel="noopener noreferrer" className="text-[13px] text-wp-fg/75 underline decoration-white/25 underline-offset-4 hover:text-wp-fg">
                Visit {original.host}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          )}

          <OriginalSources story={story} />
          <BackgroundReading story={story} />

          <FiledUnder story={story} onPick={(params) => navigate("explore", { ...params, ...(recent ? {} : { scope: "all" }) })} />

          <div className="flex flex-wrap gap-1.5">
            {story.topics.map((t) => (
              <button key={t} type="button" onClick={() => navigate("explore", { q: t })} className="wp-touch rounded-full border border-white/12 px-3 py-1 text-[12.5px] text-wp-fg/75 hover:border-white/30 hover:text-wp-fg">
                {t}
              </button>
            ))}
          </div>

          {event && (
            <button type="button" onClick={() => navigate("intelligence", { event: event.id })} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left hover:border-white/30">
              <span>
                <span className="block font-label text-[12px] tracking-[0.2em] text-wp-muted uppercase">Part of an event</span>
                <span className="text-[14.5px] font-semibold">{event.title}</span>
                <span className="block text-[12.5px] text-wp-muted">Timeline, context and related developments</span>
              </span>
              <Icon name="arrow" className="size-4 shrink-0" />
            </button>
          )}

          <p className="rounded-xl border border-white/[0.07] px-4 py-2.5 text-[12.5px] text-wp-muted" aria-live="polite">
            <Icon name="flame" className="mr-1.5 inline size-3.5 -translate-y-px" />
            {counted
              ? "Counted toward today's Pulse Streak."
              : failed
                ? "Couldn't record this reading — check your connection."
              : `Counts toward your streak after ${STREAK_RULE.secondsPerStory} seconds of reading (${Math.min(seconds, STREAK_RULE.secondsPerStory)}/${STREAK_RULE.secondsPerStory}).`}
          </p>

          <ImageCredits story={story} />

          {related.length > 0 && (
            <section aria-labelledby="reader-related" className="border-t border-white/[0.07] pt-5">
              <h3 id="reader-related" className="mb-3 font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">
                Related stories
              </h3>
              <div className="flex flex-col gap-4">
                {related.map((r) => (
                  <StoryCard key={r.id} story={r} variant="line" headingLevel={4} />
                ))}
              </div>
            </section>
          )}
        </div>
    </Drawer>
  );
}

/** Every category the story is filed under: primary and secondary, each with its subcategories. */
function FiledUnder({ story, onPick }: { story: Story; onPick: (params: Record<string, string>) => void }) {
  const { service } = usePulse();
  const tax = service.taxonomy;
  const tops = [story.category, ...(story.secondary ?? [])].map((c) => tax.resolve(c) ?? c);
  const subsOf = (top: string) => (story.subcategories ?? []).filter((c) => tax.rootOf(c) === top);
  return (
    <section aria-labelledby="reader-filed">
      <h3 id="reader-filed" className="font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">
        Filed under
      </h3>
      <ul className="mt-2 flex flex-col gap-1.5">
        {tops.map((top, i) => (
          <li key={top} className="flex flex-wrap items-center gap-1.5 text-[13px]">
            <button type="button" onClick={() => onPick({ category: top })} className="wp-touch font-semibold text-wp-fg/90 underline decoration-white/20 underline-offset-4 hover:decoration-white/60">
              {tax.name(top)}
            </button>
            {i === 0 && tops.length > 1 && <span className="font-label text-[12px] tracking-[0.18em] text-wp-muted uppercase">Primary</span>}
            {subsOf(top).map((sub) => (
              <button key={sub} type="button" onClick={() => onPick({ category: top, subcategory: sub })} className="wp-touch rounded-full border border-white/12 px-2.5 py-0.5 text-[12px] text-wp-fg/70 hover:border-white/30 hover:text-wp-fg">
                {tax.name(sub)}
              </button>
            ))}
          </li>
        ))}
      </ul>
      <WhereAndWho story={story} onPick={onPick} />
    </section>
  );
}

/** The story's countries, places (with the state they are in) and the organisations it names. Only what is recorded. */
function WhereAndWho({ story, onPick }: { story: Story; onPick: (params: Record<string, string>) => void }) {
  const { service } = usePulse();
  const geo = service.geo;
  const places = (story.places ?? []).filter((id) => geo.place(id));
  const orgs = (story.organisations ?? []).map((id) => geo.organisation(id)).filter((o) => o !== undefined);
  const chip = "wp-touch rounded-full border border-white/12 px-2.5 py-0.5 text-[12px] text-wp-fg/70 hover:border-white/30 hover:text-wp-fg";
  return (
    <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1.5 text-[13px]">
      <dt className="text-wp-muted">Where</dt>
      <dd className="flex flex-wrap items-center gap-1.5">
        {story.countries.map((c) => (
          <button key={c} type="button" onClick={() => onPick({ country: c })} className={chip}>
            {geo.countryName(c)}
          </button>
        ))}
        {places.map((id) => (
          <button key={id} type="button" onClick={() => onPick({ country: geo.place(id)!.country, place: id })} className={chip}>
            {geo.placeLabel(id)}
          </button>
        ))}
      </dd>
      {orgs.length > 0 && (
        <>
          <dt className="text-wp-muted">Organisations</dt>
          <dd className="flex flex-wrap items-center gap-1.5">
            {orgs.map((o) => (
              <button key={o.id} type="button" onClick={() => onPick({ organisation: o.id })} className={chip} title={o.name}>
                {o.acronym ? `${o.acronym} · ${o.name}` : o.name}
              </button>
            ))}
          </dd>
        </>
      )}
    </dl>
  );
}
