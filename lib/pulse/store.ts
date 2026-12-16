"use client";

import { useSyncExternalStore } from "react";
import { meApi } from "./api";
import { localDay } from "./dates";
import { recordRead, type ReadLog } from "./streak";

/**
 * Personal data: saved stories, history, follows, reading log, preferences.
 * - Account mode (signed in): the server is the source of truth (FastAPI /me). Changes show at once
 *   and are sent to the server; if a request fails the state is reloaded from it. Nothing personal is
 *   written to this browser's storage.
 * - Device mode (development preview): kept in localStorage, and the UI says so.
 * Recent searches stay on the device in both modes.
 */
export interface NotificationPrefs {
  breaking: boolean;
  followedTopics: boolean;
  followedCountries: boolean;
  eventUpdates: boolean;
  savedStories: boolean;
}

export interface PulseState {
  saved: { id: string; at: number }[];
  history: { id: string; at: number }[];
  follows: { countries: string[]; categories: string[]; topics: string[] };
  reads: ReadLog;
  recentSearches: string[];
  notify: NotificationPrefs;
  /** Account mode: false until the first load from the server finished. */
  ready: boolean;
  /** Account mode: the last request to the server failed. */
  syncError: boolean;
}

export type StoreMode = "device" | "account";

const KEY = "wp-pulse-v1";
const SEARCH_KEY = "wp-recent-searches";

export const EMPTY_STATE: PulseState = {
  saved: [],
  history: [],
  follows: { countries: [], categories: [], topics: [] },
  reads: {},
  recentSearches: [],
  notify: { breaking: true, followedTopics: true, followedCountries: true, eventUpdates: true, savedStories: false },
  ready: false,
  syncError: false,
};

let mode: StoreMode = "device";
let state: PulseState = EMPTY_STATE;
let loaded = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

function readSearches(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEARCH_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  if (mode === "account") {
    state = { ...EMPTY_STATE, recentSearches: readSearches() };
    void reloadFromServer();
    return;
  }
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<PulseState>) : {};
    state = {
      ...EMPTY_STATE,
      ...v,
      follows: { ...EMPTY_STATE.follows, ...v.follows },
      notify: { ...EMPTY_STATE.notify, ...v.notify },
      recentSearches: v.recentSearches ?? readSearches(),
      ready: true,
      syncError: false,
    };
  } catch {
    state = { ...EMPTY_STATE, ready: true };
  }
}

async function reloadFromServer() {
  try {
    const p = await meApi.pulse();
    state = {
      ...state,
      saved: p.saved,
      history: p.history,
      follows: { ...EMPTY_STATE.follows, ...p.follows },
      reads: p.reads,
      notify: { ...EMPTY_STATE.notify, ...p.notify } as NotificationPrefs,
      ready: true,
      syncError: false,
    };
  } catch {
    state = { ...state, ready: true, syncError: true };
  }
  emit();
}

function set(next: PulseState) {
  state = next;
  try {
    if (mode === "device") {
      localStorage.setItem(KEY, JSON.stringify({ ...state, ready: undefined, syncError: undefined }));
    }
    localStorage.setItem(SEARCH_KEY, JSON.stringify(state.recentSearches));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
  emit();
}

/** Send a change to the server; on failure, flag it and reload the truth from the server. */
function sync(request: () => Promise<unknown>) {
  if (mode !== "account") return;
  request().catch(() => {
    state = { ...state, syncError: true };
    emit();
    void reloadFromServer();
  });
}

/** Called once by the dashboard before rendering. */
export function configureStore(next: StoreMode) {
  if (mode === next) return;
  mode = next;
  loaded = false;
  state = EMPTY_STATE;
}

export const storeMode = () => mode;

function subscribe(l: () => void) {
  load();
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (mode === "device" && e.key === KEY) {
      loaded = false;
      load();
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot() {
  load();
  return state;
}

export function usePulseState(): PulseState {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY_STATE);
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export const pulseActions = {
  toggleSaved(id: string) {
    const s = snapshot();
    const has = s.saved.some((x) => x.id === id);
    set({ ...s, saved: has ? s.saved.filter((x) => x.id !== id) : [{ id, at: Date.now() }, ...s.saved] });
    sync(() => meApi.bookmark(id, !has));
  },
  /** The reader opened a story (history). The server records it when the reading starts. */
  opened(id: string) {
    const s = snapshot();
    set({ ...s, history: [{ id, at: Date.now() }, ...s.history.filter((x) => x.id !== id)].slice(0, 100) });
  },
  /**
   * Starts a reading. Returns a function to call after 10 s of visible reading; it resolves to
   * whether the story now counts toward today's streak.
   */
  beginReading(id: string): (activeSeconds: number) => Promise<boolean> {
    if (mode === "device") {
      return async () => {
        const s = snapshot();
        const reads = recordRead(s.reads, localDay(), id);
        if (reads !== s.reads) set({ ...s, reads });
        return true;
      };
    }
    const started = meApi.startRead(id).catch(() => null);
    return async (activeSeconds) => {
      const r = await started;
      if (!r) return false;
      try {
        const done = await meApi.completeRead(r.readId, activeSeconds);
        if (done.counted) {
          const s = snapshot();
          set({ ...s, reads: recordRead(s.reads, done.day, id) });
        }
        return true;
      } catch {
        return false;
      }
    };
  },
  toggleFollow(kind: keyof PulseState["follows"], value: string) {
    const s = snapshot();
    const on = !s.follows[kind].includes(value);
    set({ ...s, follows: { ...s.follows, [kind]: toggle(s.follows[kind], value) } });
    sync(() => meApi.follow(kind, value, on));
  },
  rememberSearch(text: string) {
    const t = text.trim();
    if (t.length < 2) return;
    const s = snapshot();
    set({ ...s, recentSearches: [t, ...s.recentSearches.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6) });
  },
  clearSearches() {
    set({ ...snapshot(), recentSearches: [] });
  },
  setNotify(key: keyof NotificationPrefs, on: boolean) {
    const s = snapshot();
    set({ ...s, notify: { ...s.notify, [key]: on } });
    sync(() => meApi.prefs({ notify: { [key]: on } }));
  },
  clearHistory() {
    set({ ...snapshot(), history: [] });
    sync(() => meApi.clearHistory());
  },
  retrySync() {
    void reloadFromServer();
  },
};
