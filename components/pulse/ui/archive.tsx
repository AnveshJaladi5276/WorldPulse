"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { ApiError, archiveApi, type Discovery } from "@/lib/pulse/api";
import { useDiscoveryWatch, useFacets, type ArchiveSearch } from "@/lib/pulse/archive";
import { formatDays } from "@/lib/pulse/latest";
import { correct } from "@/lib/pulse/text";
import type { Story } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { Icon } from "./Icon";
import { DemoBadge } from "./primitives";

const solid = "wp-touch rounded-full bg-wp-fg px-5 py-2 text-[13px] font-semibold text-black hover:bg-white disabled:opacity-60";

/** On phones, filters wait behind one button so the results come first. Wider screens always show them. */
export function Filters({ label = "Filters", active = 0, startOpen = false, className = "", children }: { label?: string; active?: number; startOpen?: boolean; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="wp-touch mt-3 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 text-[14px] text-wp-fg/85 sm:hidden"
      >
        {label}
        {active > 0 && ` (${active})`}
        <Icon name="chevron" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={id} className={`${open ? "" : "max-sm:hidden"} ${className}`}>
        {children}
      </div>
    </>
  );
}

/** Says which days the latest news covers. */
export function WindowBadge() {
  const { days } = usePulse();
  return <DemoBadge>{days ? `Last 3 days · ${formatDays(days)}` : "Last 3 days"}</DemoBadge>;
}

/** A short "nothing here" that doesn't claim it before the latest news has loaded, or when it couldn't be. */
export function useNothing(): (text: string) => string {
  const { source } = usePulse().data;
  return (text) => (source === "loading" ? "Loading…" : source === "error" ? "Couldn't be loaded." : text);
}

/** In place of latest news when there is none: still loading, unreachable, or really nothing. Older stories never fill the gap. */
export function NoLatest({ what = "No news", onOlder, children }: { what?: string; onOlder?: () => void; children?: ReactNode }) {
  const { data, days, navigate, reloadNews } = usePulse();
  if (data.source === "loading") return <Message title="Loading the latest news…" />;
  if (data.source === "error")
    return (
      <Message title="The latest news couldn't be loaded." hint="The news service can't be reached. Nothing older is shown in its place.">
        <button type="button" onClick={reloadNews} className={solid}>
          Try again
        </button>
      </Message>
    );
  return (
    <Message
      title={`${what} from the last three days${days ? ` (${formatDays(days)})` : ""}.`}
      hint={`${data.ingested === 0 ? "Live news sources aren't connected yet. " : ""}Older stories aren't used to fill this space, but you can search for them.`}
    >
      {children ?? (
        <button type="button" onClick={onOlder ?? (() => navigate("archive"))} className={solid}>
          Search older news
        </button>
      )}
    </Message>
  );
}

export function Message({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="px-2 py-10 text-center" role="status">
      <p className="text-[15px]">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-xl text-[13px] text-wp-muted">{hint}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

const asMap = (r: Record<string, number>) => new Map(Object.entries(r));
/** Story counts over everything stored, for the filters. Undefined until they have loaded. */
export function useCounts() {
  const { value } = useFacets();
  return useMemo(
    () => value && { country: asMap(value.country), region: asMap(value.region), place: asMap(value.place), organisation: asMap(value.organisation), category: asMap(value.category) },
    [value],
  );
}

const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? "story" : "stories"}`;

/**
 * A historical search's results, page by page, with its honest states: searching, failed, nothing
 * stored, only close matches; where the stories came from; and what can be done about missing ones.
 */
export function ArchiveResults({ search, asked, note, onCorrect, children }: { search: ArchiveSearch; asked: string; note?: string; /** Searches again with misspelt words corrected. */ onCorrect?: { text: string; run: (text: string) => void }; children: (stories: Story[]) => ReactNode }) {
  const { status, results: r, hasMore, loadMore, refresh } = search;
  if (status === "loading") return <Message title="Searching the archive…" />;
  if (!r)
    return (
      <Message title="The search couldn't be completed." hint="The news service can't be reached, so this doesn't mean there are no stories.">
        <button type="button" onClick={refresh} className={solid}>
          Try again
        </button>
      </Message>
    );
  const better = onCorrect && r.corrections && Object.keys(r.corrections).length > 0 ? correct(onCorrect.text, r.corrections) : undefined;
  const request = r.discovery.request?.id;
  const fresh = request === undefined ? 0 : r.items.filter((s) => s.discoveryId === request).length;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-[13px] text-wp-muted" aria-live="polite">
          {r.match === "closest" ? `Nothing matches ${asked} exactly. ${count(r.total)} come${r.total === 1 ? "s" : ""} closest.` : `${count(r.total)}.`}
          {r.items.length < r.total ? ` Showing ${r.items.length.toLocaleString()}.` : ""}
          {note ? ` ${note}` : ""}
        </p>
        {r.total > 0 && (
          <span className="flex flex-wrap gap-2">
            {fresh < r.items.length && <DemoBadge>From stored records</DemoBadge>}
            {fresh > 0 && <DemoBadge>{fresh} newly retrieved</DemoBadge>}
          </span>
        )}
      </div>
      {better && (
        <p className="mb-5 text-[14.5px]">
          Did you mean{" "}
          <button type="button" onClick={() => onCorrect!.run(better)} className="font-semibold underline underline-offset-4 hover:decoration-2">
            {better}
          </button>
          ?
        </p>
      )}
      {status === "error" && (
        <p role="status" className="mb-4 text-[13px] text-wp-fg/80">
          These results couldn&apos;t be refreshed.{" "}
          <button type="button" onClick={refresh} className="underline underline-offset-2">
            Try again
          </button>
        </p>
      )}
      {r.total > 0 ? children(r.items) : <Message title={`No stored story matches ${asked}.`} hint="Try fewer words, other dates, or remove a filter." />}
      {hasMore && (
        <div className="mt-6 text-center">
          {r.more === "error" && <p className="mb-2 text-[13px] text-wp-muted">The next stories couldn&apos;t be loaded.</p>}
          <button type="button" onClick={loadMore} disabled={r.more === "loading"} className={solid}>
            {r.more === "loading" ? "Loading…" : r.more === "error" ? "Try again" : "Load more"}
          </button>
        </div>
      )}
      <DiscoveryNotice discovery={r.discovery} onChange={refresh} />
    </>
  );
}

/** When the archive is missing what was searched: whether publishers can be searched, and how that is going. */
function DiscoveryNotice({ discovery, onChange }: { discovery: Discovery; onChange: () => void }) {
  const { email } = usePulse();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { needed, available, request, query } = discovery;
  useDiscoveryWatch(request, onChange);
  if (!needed) return null;
  const open = request?.status === "waiting" || request?.status === "running";
  const ask = async () => {
    setBusy(true);
    setProblem("");
    try {
      await archiveApi.askDiscovery(query ?? {});
      onChange();
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : "The request couldn't be sent.");
    }
    setBusy(false);
  };
  return (
    <aside aria-label="Missing from the archive" className="wp-glass-inset mt-6 rounded-2xl px-4 py-4 text-[13.5px] sm:px-5">
      <p className="font-semibold">Not in the archive yet</p>
      <p className="mt-1 text-wp-fg/70" aria-live="polite">
        {!available
          ? "Finding older news outside World Pulse needs an extra search of the original publishers, which isn't connected yet."
          : request?.status === "waiting"
            ? "A search of the original publishers is waiting to start. New stories appear here by themselves."
            : request?.status === "running"
              ? "The original publishers are being searched. New stories appear here by themselves."
              : request?.status === "done"
                ? "The original publishers were searched, and nothing that matches exactly was found."
                : request?.status === "failed"
                  ? `The search of the original publishers failed.${request.message ? ` ${request.message}` : ""}`
                  : "World Pulse can search the original publishers for it."}
      </p>
      {problem && <p className="mt-1 text-wp-fg/90">{problem}</p>}
      {available && !open && request?.status !== "done" && email && query && Object.keys(query).length > 0 && (
        <button type="button" onClick={ask} disabled={busy} className={`mt-3 ${solid}`}>
          {busy ? "Asking…" : request ? "Try again" : "Search publishers"}
        </button>
      )}
    </aside>
  );
}
