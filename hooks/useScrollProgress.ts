"use client";

import { useEffect, useRef, type RefObject } from "react";
import { clamp01 } from "@/lib/intro/easing";

/**
 * Shared, mutable scroll state. Written by one passive scroll listener, read every frame by the
 * scene. Kept in a ref so scrolling never re-renders React.
 */
export interface ScrollStore {
  /** Raw scroll progress through the track, 0 → 1. */
  target: number;
  /** When true the scene jumps straight to `target` instead of easing (load, restore, resize). */
  snap: boolean;
  /** Set by the canvas so scrolling can request a frame (the canvas renders on demand). */
  invalidate: (() => void) | null;
}

const RESTORE_WINDOW_MS = 700;

/** Lets the canvas register its on-demand render trigger; returns a detach function. */
export function attachRenderer(store: ScrollStore, invalidate: () => void): () => void {
  store.invalidate = invalidate;
  store.snap = true;
  invalidate();
  return () => {
    if (store.invalidate === invalidate) store.invalidate = null;
  };
}

/** Returns true once if the scene should jump straight to the target (and clears the flag). */
export function consumeSnap(store: ScrollStore): boolean {
  const snap = store.snap;
  store.snap = false;
  return snap;
}

export function useScrollProgress(trackRef: RefObject<HTMLElement | null>) {
  const store = useRef<ScrollStore>({ target: 0, snap: true, invalidate: null });

  useEffect(() => {
    const mountedAt = performance.now();
    const read = () => {
      const el = trackRef.current;
      if (!el) return;
      const max = el.offsetHeight - window.innerHeight;
      store.current.target = max > 0 ? clamp01(window.scrollY / max) : 0;
    };
    const onScroll = () => {
      read();
      // The browser restores the previous scroll position shortly after load: jump, don't glide.
      if (performance.now() - mountedAt < RESTORE_WINDOW_MS) store.current.snap = true;
      store.current.invalidate?.();
    };
    const onResize = () => {
      read();
      store.current.snap = true;
      store.current.invalidate?.();
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [trackRef]);

  return store;
}
