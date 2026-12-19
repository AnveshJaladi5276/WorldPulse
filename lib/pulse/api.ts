"use client";

import type { Category, CategoryAlias, Country, Organisation, Place, PulseEvent, Region, Story } from "./types";

/** Browser calls to the FastAPI backend through this site's /api proxy (same origin, cookie included). */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    method: init?.method ?? (init?.json !== undefined ? "POST" : "GET"),
    headers: init?.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = ((await res.json()) as { detail?: string }).detail ?? detail;
    } catch {}
    throw new ApiError(res.status, String(detail));
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export interface NewsStatus {
  curated: number;
  ingested: number;
  latestPublishedAt: string | null;
  lastIngestionAt: string | null;
}

export interface TaxonomyData {
  categories: Category[];
  aliases: CategoryAlias[];
  regions: Region[];
  countries: Country[];
  places: Place[];
  organisations: Organisation[];
}

const LATEST_PAGE = 500;

export const newsStatus = () => call<NewsStatus>("/news/status");

async function loadLatest(): Promise<Story[]> {
  const stories = new Map<string, Story>();
  for (let offset = 0; ; offset += LATEST_PAGE) {
    const page = await call<{ total: number; items: Story[] }>(`/news/latest?tz=${encodeURIComponent(timeZone())}&limit=${LATEST_PAGE}&offset=${offset}`);
    for (const s of page.items) stories.set(s.id, s);
    if (offset + page.items.length >= page.total || page.items.length === 0) return [...stories.values()];
  }
}

/** The latest three days (all of them, page by page) and what the dashboard needs to label them. */
export async function loadNews(): Promise<{ stories: Story[]; events: PulseEvent[]; status: NewsStatus; taxonomy: TaxonomyData }> {
  const [status, events, taxonomy, stories] = await Promise.all([
    call<NewsStatus>("/news/status"),
    call<{ items: PulseEvent[] }>("/news/events"),
    call<TaxonomyData>("/news/taxonomy"),
    loadLatest(),
  ]);
  return { stories, events: events.items, status, taxonomy: {
      categories: taxonomy.categories,
      aliases: taxonomy.aliases ?? [],
      regions: taxonomy.regions ?? [],
      countries: taxonomy.countries ?? [],
      places: taxonomy.places ?? [],
      organisations: taxonomy.organisations ?? [],
    },
  };
}

export interface DiscoveryRequest {
  id: number;
  query: Record<string, unknown>;
  status: "waiting" | "running" | "done" | "failed";
  message: string | null;
}

/** What a search says about looking beyond the stored archive (the future n8n workflow). */
export interface Discovery {
  /** Nothing stored matches exactly, so the archive is missing it. */
  needed: boolean;
  /** The workflow is connected. */
  available: boolean;
  message?: string;
  query?: Record<string, unknown>;
  request?: DiscoveryRequest;
}

export interface SearchPage {
  items: Story[];
  total: number;
  limit: number;
  offset: number;
  match: "exact" | "closest" | "none";
  /** Misspelt words and what some story has instead, when searching for that finds something. */
  corrections?: Record<string, string>;
  discovery: Discovery;
}

export interface Facets {
  total: number;
  country: Record<string, number>;
  region: Record<string, number>;
  place: Record<string, number>;
  organisation: Record<string, number>;
  category: Record<string, number>;
  years: { year: number; count: number }[];
}

export interface Calendar {
  items: { value: number; count: number }[];
}

/** The whole stored archive, read on request. */
export const archiveApi = {
  search: (params: string, offset: number, limit: number) => call<SearchPage>(`/news/search?${params}&limit=${limit}&offset=${offset}`),
  byIds: (ids: string[]) => call<{ items: Story[] }>(`/news/articles?limit=${Math.max(1, ids.length)}&ids=${encodeURIComponent(ids.join(","))}`),
  related: (id: string) => call<{ items: Story[] }>(`/news/articles/${encodeURIComponent(id)}/related`),
  facets: () => call<Facets>("/news/facets"),
  calendar: (params: string) => call<Calendar>(`/news/calendar?${params}`),
  askDiscovery: (query: Record<string, unknown>) => call<DiscoveryRequest>("/news/discovery", { json: { query } }),
  discovery: (id: number) => call<DiscoveryRequest>(`/news/discovery/${id}`),
};

export interface ServerPulse {
  email: string;
  saved: { id: string; at: number }[];
  history: { id: string; at: number }[];
  follows: { countries: string[]; categories: string[]; topics: string[] };
  reads: Record<string, string[]>;
  notify: Record<string, boolean>;
  streak: { current: number; longest: number; today: string; readToday: number };
}

export const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

export const meApi = {
  pulse: () => call<ServerPulse>(`/me/pulse?tz=${encodeURIComponent(timeZone())}`),
  bookmark: (id: string, saved: boolean) => call("/me/bookmarks", { json: { id, saved } }),
  follow: (kind: string, value: string, on: boolean) => call("/me/follows", { json: { kind, value, on } }),
  prefs: (body: { notify?: Record<string, boolean>; timezone?: string }) => call("/me/prefs", { json: body }),
  clearHistory: () => call("/me/history/clear", { method: "POST" }),
  startRead: (id: string) => call<{ readId: number }>("/me/reads", { json: { id, timezone: timeZone() } }),
  completeRead: (readId: number, activeSeconds: number) =>
    call<{ counted: boolean; day: string }>(`/me/reads/${readId}/complete`, { json: { activeSeconds } }),
};
