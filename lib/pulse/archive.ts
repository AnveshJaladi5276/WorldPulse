"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { archiveApi, type Calendar, type DiscoveryRequest, type Facets, type SearchPage } from "./api";
import { archiveParams, type ArchiveQuery } from "./archiveQuery";
import type { Story } from "./types";

/**
 * Historical search, kept apart from the latest feed: every list here is read page by page from the
 * whole stored archive. Results are remembered, so they are still there when the reader comes back
 * from a story or another page.
 */

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/** A remembered answer of the API. `stale` ones are shown until asked for again. */
interface Entry<T> {
  status: "loading" | "ready" | "error";
  value?: T;
  stale?: boolean;
}

/** Remembers answers by key, at most `max` of them. */
function remember<T>(load: (key: string) => Promise<T>, max = 30) {
  const entries = new Map<string, Entry<T>>();
  const set = (key: string, e: Entry<T>) => {
    entries.delete(key);
    entries.set(key, e);
    if (entries.size > max) entries.delete(entries.keys().next().value!);
    changed();
  };
  const fetchNow = (key: string) => {
    // What is on screen stays while it is refreshed.
    const pending: Entry<T> = { status: "loading", value: entries.get(key)?.value };
    set(key, pending);
    load(key).then(
      (value) => entries.get(key) === pending && set(key, { status: "ready", value }),
      () => entries.get(key) === pending && set(key, { status: "error", value: pending.value }),
    );
  };
  return {
    get: (key: string) => entries.get(key),
    set,
    fetch: fetchNow,
    ensure(key: string) {
      const e = entries.get(key);
      if (!e || e.stale || e.status === "error") fetchNow(key);
    },
    invalidate() {
      for (const [k, e] of entries) if (e.status !== "loading") entries.set(k, { ...e, stale: true });
    },
  };
}
type Store<T> = ReturnType<typeof remember<T>>;

const LOADING = { status: "loading" } as const;
function useEntry<T>(store: Store<T>, key: string | null): Entry<T> {
  const get = () => (key === null ? undefined : store.get(key));
  const entry = useSyncExternalStore(subscribe, get, () => undefined);
  useEffect(() => {
    if (key !== null) store.ensure(key);
  }, [store, key]);
  return entry ?? LOADING;
}

// ---- stories by id --------------------------------------------------------------------------

/** null: the API says there is no such story. */
const stories = new Map<string, Story | null>();
let storiesVersion = 0;
export function rememberStories(list: Story[]) {
  for (const s of list) stories.set(s.id, s);
}

const byId = remember<Story[]>(async (key) => {
  const ids = key.split(",");
  const found = (await archiveApi.byIds(ids)).items;
  for (const id of ids) stories.set(id, null);
  rememberStories(found);
  storiesVersion += 1;
  return found;
});

/** Stories by id, whichever part of the archive they are in. */
export function useStories(ids: string[]): { stories: Map<string, Story>; loading: boolean; failed: boolean; retry: () => void } {
  const key = ids.join(",");
  const version = useSyncExternalStore(subscribe, () => storiesVersion, () => 0);
  const { found, chunks } = useMemo(() => {
    void version; // recomputed when stories arrive
    const all = key ? key.split(",") : [];
    const missing = all.filter((id) => !stories.has(id));
    const chunks: string[] = [];
    for (let i = 0; i < missing.length; i += 100) chunks.push(missing.slice(i, i + 100).join(","));
    const found = new Map<string, Story>();
    for (const id of all) {
      const s = stories.get(id);
      if (s) found.set(id, s);
    }
    return { found, chunks };
  }, [key, version]);
  useEffect(() => {
    for (const c of chunks) if (byId.get(c)?.status !== "loading") byId.fetch(c);
  }, [chunks]);
  const failed = useSyncExternalStore(subscribe, () => chunks.some((c) => byId.get(c)?.status === "error"), () => false);
  return { stories: found, loading: chunks.length > 0 && !failed, failed, retry: () => chunks.forEach((c) => byId.fetch(c)) };
}

export async function getStory(id: string): Promise<Story | undefined> {
  if (!stories.get(id)) rememberStories((await archiveApi.byIds([id])).items);
  return stories.get(id) ?? undefined;
}

// ---- search ---------------------------------------------------------------------------------

export interface SearchResults extends Omit<SearchPage, "offset" | "limit"> {
  /** How many rows were read so far (the next page starts here). */
  read: number;
  more: "idle" | "loading" | "error";
}

const PAGE = 24;

async function readPage(key: string, offset: number, limit = PAGE): Promise<SearchPage> {
  const page = await archiveApi.search(key, offset, limit);
  rememberStories(page.items);
  return page;
}

const searches = remember<SearchResults>(async (key) => {
  const { items, total, match, corrections, discovery } = await readPage(key, 0);
  return { items, total, match, corrections, discovery, read: items.length, more: "idle" };
});

/** Adds the next page. A story that moved between pages while reading is shown once. */
export function addPage(r: SearchResults, page: SearchPage): SearchResults {
  const known = new Set(r.items.map((s) => s.id));
  return {
    total: page.total,
    match: page.match,
    corrections: page.corrections,
    discovery: page.discovery,
    items: [...r.items, ...page.items.filter((s) => !known.has(s.id))],
    read: r.read + page.items.length,
    more: "idle",
  };
}

export interface ArchiveSearch {
  status: "idle" | "loading" | "ready" | "error";
  results?: SearchResults;
  hasMore: boolean;
  loadMore: () => void;
  /** Runs the search again. */
  refresh: () => void;
}

/** Searches everything stored; null = nothing was asked. */
export function useArchiveSearch(query: ArchiveQuery | null): ArchiveSearch {
  const key = query ? archiveParams(query) : null;
  const e = useEntry(searches, key);
  const refresh = useCallback(() => {
    if (key !== null) searches.fetch(key);
  }, [key]);
  const loadMore = useCallback(() => {
    const now = key === null ? undefined : searches.get(key);
    if (key === null || now?.status !== "ready" || !now.value || now.value.more === "loading") return;
    const before = now.value;
    const pending: Entry<SearchResults> = { ...now, value: { ...before, more: "loading" } };
    searches.set(key, pending);
    readPage(key, before.read).then(
      (page) => searches.get(key) === pending && searches.set(key, { status: "ready", value: addPage(before, page) }),
      () => searches.get(key) === pending && searches.set(key, { ...now, value: { ...before, more: "error" } }),
    );
  }, [key]);
  if (key === null) return { status: "idle", hasMore: false, loadMore, refresh };
  return {
    status: e.status === "loading" && e.value ? "ready" : e.status,
    results: e.value,
    hasMore: !!e.value && e.value.read < e.value.total,
    loadMore,
    refresh,
  };
}

/** The first results of a search, for the globe and the suggestions. */
export const findInArchive = (query: ArchiveQuery, limit = 60) => readPage(archiveParams(query), 0, limit);

// ---- counts, calendar, related ---------------------------------------------------------------

const facets = remember<Facets>(() => archiveApi.facets());
/** Counts over everything stored. */
export const useFacets = () => useEntry(facets, "all");

const calendars = remember<Calendar>((key) => archiveApi.calendar(key));
/** Months of a year, or days of a month, that have stories. */
export function useCalendar(year?: number, month?: number): Calendar["items"] {
  const key = year ? `year=${year}${month ? `&month=${month}` : ""}` : null;
  return useEntry(calendars, key).value?.items ?? [];
}

export const getRelated = async (id: string): Promise<Story[]> => {
  const { items } = await archiveApi.related(id);
  rememberStories(items);
  return items;
};
const relatives = remember<Story[]>(getRelated);
const NONE: Story[] = [];
export const useRelated = (id: string | null): Story[] => useEntry(relatives, id).value ?? NONE;

/** New articles arrived: remembered answers are asked for again the next time they are needed. */
export function invalidateArchive() {
  searches.invalidate();
  facets.invalidate();
  calendars.invalidate();
  relatives.invalidate();
  refreshCounts();
}

/** Counts stay on screen for long, so they are refreshed at once when they are outdated or had failed. */
export function refreshCounts() {
  const e = facets.get("all");
  if (e?.stale || e?.status === "error") facets.fetch("all");
}

// ---- discovery -------------------------------------------------------------------------------

const CHECK_DISCOVERY = 20_000;

/** Watches a request that is waiting or running, and calls `onChange` when its status changes. */
export function useDiscoveryWatch(request: DiscoveryRequest | undefined, onChange: () => void) {
  const status = request?.status;
  const open = request && (status === "waiting" || status === "running") ? request.id : null;
  useEffect(() => {
    if (open === null) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      archiveApi.discovery(open).then(
        (r) => {
          if (r.status !== status) onChange();
        },
        () => {},
      );
    }, CHECK_DISCOVERY);
    return () => window.clearInterval(id);
  }, [open, status, onChange]);
}
