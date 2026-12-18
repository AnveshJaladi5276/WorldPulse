import type { GlobeSearchRequest } from "./searchResults";

/**
 * Link between the dashboard search and the 3D globe. The search asks the globe to spin and land on
 * a place; each frame the globe reports where the pinned places are on screen, so the DOM pins and
 * the result card can follow Earth (also while it is dragged).
 */
export interface GlobePlace {
  key: string;
  lat: number;
  lon: number;
}
export interface PinOnScreen {
  key: string;
  x: number;
  y: number;
  /** 0 behind Earth … 1 facing the viewer. */
  facing: number;
}
/** "gone": the search wasn't about a place, so Earth has vanished to make room for the news. */
export type SeekPhase = "idle" | "spinup" | "land" | "landed" | "gone";
export interface GlobeRequest {
  id: number;
  /** null = no result: spin, slow down, carry on. */
  target: GlobePlace | null;
  others: GlobePlace[];
  /** Skip the fast spin (reduced motion, or moving between results). */
  direct: boolean;
  /** Vanish at the end of the spin (until released or the next search). */
  vanish: boolean;
}

type Frame = { phase: SeekPhase; pins: PinOnScreen[] };
let request: GlobeRequest | null = null;
let releaseAsked = false;
let attached = false;
let nextId = 1;
let runner: ((r: GlobeSearchRequest) => void) | null = null;
let last: Frame = { phase: "idle", pins: [] };
const listeners = new Set<(f: Frame) => void>();

export const globeSearch = {
  /** True while a 3D globe is on screen to search on. */
  available: () => attached && runner !== null,
  /** The dashboard registers what a search on the globe does (spin, pin, card). */
  setRunner(fn: ((r: GlobeSearchRequest) => void) | null) {
    runner = fn;
  },
  /** Runs a search on the globe; false if there is no globe (the caller falls back to Explore). */
  run(r: GlobeSearchRequest) {
    if (!attached || !runner) return false;
    runner(r);
    return true;
  },
  setAttached(v: boolean) {
    attached = v;
  },
  seek(target: GlobePlace | null, others: GlobePlace[], direct: boolean, vanish = false) {
    releaseAsked = false;
    request = { id: nextId++, target, others, direct, vanish };
    return request.id;
  },
  release() {
    request = null;
    releaseAsked = true;
  },
  /** Globe side: take the pending request / release (each is handed over once). */
  takeRequest() {
    const r = request;
    request = null;
    return r;
  },
  takeRelease() {
    const r = releaseAsked;
    releaseAsked = false;
    return r;
  },
  publish(f: Frame) {
    last = f;
    for (const l of listeners) l(f);
  },
  current: () => last,
  subscribe(cb: (f: Frame) => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
};
