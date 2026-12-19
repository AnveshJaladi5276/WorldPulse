"use client";

import { countryName } from "@/lib/pulse/data/geography";
import { formatFuzzy } from "@/lib/pulse/dates";
import { useArchiveSearch } from "@/lib/pulse/archive";
import type { ClaimStatus, PulseEvent, SourceLink } from "@/lib/pulse/types";
import { useToday } from "../clock";
import { usePulse } from "../PulseProvider";
import { ArchiveResults, Message, NoLatest, WindowBadge } from "../ui/archive";
import { Icon } from "../ui/Icon";
import { DemoBadge, Panel, relativeTime, StoryCard, TextButton } from "../ui/primitives";
import { FollowButton } from "./CategoriesView";
import { ViewShell } from "./ExploreView";

export const CLAIM: Record<ClaimStatus, { label: string; hint: string; cls: string }> = {
  verified: { label: "Stated by sources", hint: "Stated in the linked sources; not proved independently by World Pulse", cls: "border-wp-fg/70 text-wp-fg" },
  reported: { label: "Reported", hint: "Reported or estimated; figures may vary between sources", cls: "border-white/30 border-dashed text-wp-fg/80" },
  analysis: { label: "Analysis", hint: "Interpretation written by World Pulse editors, not a fact", cls: "border-white/20 text-wp-muted italic" },
};

export function IntelligenceView() {
  const { service, route, data, reloadNews } = usePulse();
  // Those in the latest news first.
  const inNews = new Set(service.latestEvents().map((e) => e.id));
  const events = [...service.events()].sort((a, b) => Number(inNews.has(b.id)) - Number(inNews.has(a.id)));
  const event = route.params.event ? service.event(route.params.event) : undefined;
  if (event) return <EventDetail key={event.id} event={event} />;
  // An event's page is opened by its address: say what is going on instead of showing the list.
  if (route.params.event && data.source !== "api")
    return (
      <ViewShell eyebrow="Intelligence" title="Events, explained">
        <Panel as="div" className="p-4 sm:p-6">
          {data.source === "loading" ? (
            <Message title="Loading the event…" />
          ) : (
            <Message title="The event couldn't be loaded." hint="The news service can't be reached.">
              <button type="button" onClick={reloadNews} className="rounded-full bg-wp-fg px-5 py-2 text-[13px] font-semibold text-black hover:bg-white">
                Try again
              </button>
            </Message>
          )}
        </Panel>
      </ViewShell>
    );
  return (
    <ViewShell
      eyebrow="Intelligence"
      title="Events, explained"
      intro="Stories grouped into the events they belong to, with timelines, context and sources. Every statement is labelled: stated by sources, reported, or analysis."
      badge={<></>}
    >
      <DailyBriefing />
      <Panel as="div" className="p-4 sm:p-6">
        <ClaimLegend />
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          {events.length === 0 && <li className="py-4 text-[14px] text-wp-muted">{data.source === "loading" ? "Loading…" : data.source === "error" ? "The events couldn't be loaded." : "No events are tracked yet."}</li>}
          {events.map((e) => (
            <li key={e.id}>
              <EventCard event={e} inNews={inNews.has(e.id)} />
            </li>
          ))}
        </ul>
      </Panel>
    </ViewShell>
  );
}

function EventCard({ event, inNews = false }: { event: PulseEvent; inNews?: boolean }) {
  const { navigate, service } = usePulse();
  return (
    <button type="button" onClick={() => navigate("intelligence", { event: event.id })} className="wp-glass-inset group flex h-full w-full flex-col rounded-2xl p-5 text-left">
      <p className="font-label text-[12px] tracking-[0.16em] text-wp-muted uppercase">
        {inNews ? "In the latest news · " : ""}
        {service.taxonomy.name(event.category, true)} · {formatFuzzy(event.timeline[0].date)} – {formatFuzzy(event.timeline[event.timeline.length - 1].date)}
      </p>
      <h2 className="mt-2 font-display text-[19px] leading-tight font-extrabold group-hover:underline group-hover:underline-offset-4">{event.title}</h2>
      <p className="mt-2 text-[13.5px] leading-relaxed text-wp-fg/70">{event.overview}</p>
      <p className="mt-auto pt-4 text-[12px] text-wp-muted">
        {event.timeline.length} milestones · {event.keyPoints.length} key points
      </p>
    </button>
  );
}

function ClaimLegend() {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-wp-muted">
      {(Object.keys(CLAIM) as ClaimStatus[]).map((k) => (
        <span key={k} className="inline-flex items-center gap-2">
          <span className={`rounded-full border px-2 py-0.5 font-label text-[12px] tracking-[0.12em] uppercase not-italic ${CLAIM[k].cls}`}>{CLAIM[k].label}</span>
          {CLAIM[k].hint}
        </span>
      ))}
    </div>
  );
}

/**
 * Daily briefing. No AI model is connected (₹0 budget), so this is assembled by plain rules from
 * the latest stories and says so. Nothing here is presented as AI output.
 */
function DailyBriefing() {
  const { service, openStory } = usePulse();
  const today = useToday();
  if (!today) return null;
  const items = service.query({ sort: "significance", limit: 5 }).map((s) => ({ s, why: relativeTime(s.publishedAt!) }));
  return (
    <Panel depth={3} as="section" aria-labelledby="briefing-title" className="p-5 sm:p-7">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">Daily briefing</p>
          <h2 id="briefing-title" className="mt-1.5 font-display text-[1.5rem] font-extrabold">
            {new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <WindowBadge />
          <DemoBadge>Assembled by rules · not AI</DemoBadge>
        </div>
      </div>
      <p className="mb-4 max-w-2xl text-[13px] text-wp-muted">
        Up to five stories from the last three days with the highest importance ratings. Chosen by simple rules; no AI is used and no text is generated.
      </p>
      {items.length === 0 && <NoLatest />}
      <ol className="flex flex-col divide-y divide-white/[0.07]">
        {items.map(({ s, why }) => (
          <li key={s.id}>
            <button type="button" onClick={() => openStory(s.id)} className="group flex w-full items-start gap-4 py-3 text-left">
              <span className="w-36 shrink-0 pt-0.5 text-[12px] text-wp-muted">{why}</span>
              <span className="text-[14.5px] leading-snug group-hover:underline group-hover:underline-offset-4">{s.headline}</span>
            </button>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function EventDetail({ event }: { event: PulseEvent }) {
  const { service, navigate, openStory } = usePulse();
  // An event is opened on purpose, so its stories come from the whole archive.
  const search = useArchiveSearch({ event: event.id, sort: "newest" });
  const stories = search.results?.items ?? [];
  const sources = new Map<string, SourceLink>();
  for (const s of stories) for (const src of s.sources) sources.set(src.url, src);
  const publishers = [...new Set([...sources.values()].map((s) => s.publisher))];
  const related = event.related.map((id) => service.event(id)).filter(Boolean) as PulseEvent[];

  return (
    <ViewShell eyebrow={`Intelligence · ${service.taxonomy.name(event.category, true)}`} title={event.title} intro={event.overview}>
      <Panel as="div" className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <FollowButton kind="topics" value={event.title} label="event" />
          <span className="text-[12.5px] text-wp-muted">{event.countries.map(countryName).join(" · ")}</span>
        </div>
        <TextButton onClick={() => navigate("intelligence")}>All events</TextButton>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Panel aria-labelledby="ev-timeline" className="p-5 sm:p-7">
          <h2 id="ev-timeline" className="mb-5 font-label text-[12px] tracking-[0.22em] text-wp-muted uppercase">
            Timeline
          </h2>
          <ol className="relative ml-1 border-l border-white/[0.12]">
            {event.timeline.map((t) => (
              <li key={t.label} className="relative pb-5 pl-6 last:pb-0">
                <span aria-hidden className="absolute top-1.5 -left-[4.5px] size-2 rounded-full bg-wp-fg" />
                <p className="font-label text-[12px] tracking-[0.1em] text-wp-muted uppercase">{formatFuzzy(t.date, true)}</p>
                {t.storyId ? (
                  <button type="button" onClick={() => openStory(t.storyId!)} className="wp-touch mt-0.5 text-left text-[15px] hover:underline hover:underline-offset-4">
                    {t.label}
                  </button>
                ) : (
                  <p className="mt-0.5 text-[15px] text-wp-fg/85">{t.label}</p>
                )}
              </li>
            ))}
          </ol>
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel aria-labelledby="ev-points" className="p-5 sm:p-7">
            <h2 id="ev-points" className="mb-4 font-label text-[12px] tracking-[0.22em] text-wp-muted uppercase">
              Key points
            </h2>
            <ul className="flex flex-col gap-3">
              {event.keyPoints.map((k) => (
                <li key={k.text} className="flex flex-col gap-1.5">
                  <span className={`self-start rounded-full border px-2 py-0.5 font-label text-[12px] tracking-[0.12em] uppercase ${CLAIM[k.status].cls}`} title={CLAIM[k.status].hint}>
                    {CLAIM[k.status].label}
                  </span>
                  <p className={`text-[14.5px] leading-relaxed ${k.status === "analysis" ? "text-wp-fg/70 italic" : ""}`}>{k.text}</p>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel aria-labelledby="ev-why" className="p-5 sm:p-7">
            <h2 id="ev-why" className="mb-2 flex items-center gap-3 font-label text-[12px] tracking-[0.22em] text-wp-muted uppercase">
              Why it matters <span className="rounded-full border border-white/20 px-2 py-0.5 text-[12px] tracking-[0.12em] italic">Analysis</span>
            </h2>
            <p className="text-[14.5px] leading-relaxed text-wp-fg/75 italic">{event.whyItMatters}</p>
          </Panel>
        </div>
      </div>

      <Panel aria-labelledby="ev-sources" className="p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="ev-sources" className="font-label text-[12px] tracking-[0.22em] text-wp-muted uppercase">
            Sources & perspectives
          </h2>
          <p className="text-[12px] text-wp-muted">
            {search.status === "loading" ? "Loading sources… " : null}
            {publishers.length} {publishers.length === 1 ? "source" : "sources"}: {publishers.join(", ")}. More perspectives appear when several publishers cover an event.
          </p>
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {[...sources.values()].map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-4 py-3 text-[13.5px] hover:border-white/30">
                <span className="min-w-0">
                  <strong className="font-semibold">{s.publisher}</strong>
                  <span className="ml-2 truncate text-[12px] text-wp-muted">{decodeURI(new URL(s.url).pathname).replace(/^\/wiki\//, "").replace(/_/g, " ")}</span>
                </span>
                <Icon name="external" className="size-4 shrink-0 text-wp-muted" />
              </a>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel aria-labelledby="ev-stories" className="p-5 sm:p-7">
        <h2 id="ev-stories" className="mb-5 font-label text-[12px] tracking-[0.22em] text-wp-muted uppercase">
          Coverage in World Pulse{search.results ? ` · ${search.results.total}` : ""}
        </h2>
        <ArchiveResults search={search} asked={`“${event.title}”`}>
          {(items) => (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((s) => (
                <StoryCard key={s.id} story={s} variant="feature" />
              ))}
            </div>
          )}
        </ArchiveResults>
      </Panel>

      {related.length > 0 && (
        <Panel aria-labelledby="ev-related" className="p-5 sm:p-7">
          <h2 id="ev-related" className="mb-4 font-label text-[12px] tracking-[0.22em] text-wp-muted uppercase">
            Related developments
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {related.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        </Panel>
      )}
    </ViewShell>
  );
}
