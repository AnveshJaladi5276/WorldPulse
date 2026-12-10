"use client";

import dynamic from "next/dynamic";
import { useRef, useSyncExternalStore } from "react";
import { useScrollProgress } from "@/hooks/useScrollProgress";

// WebGL only runs in the browser, so the canvas is excluded from the server render.
const IntroCanvas = dynamic(() => import("./IntroCanvas"), { ssr: false });

/** Total scroll distance of the intro, as a multiple of the viewport height. */
const TRACK_SCREENS = 8;

const noop = () => () => {};
const readDebug = () => new URLSearchParams(window.location.search).has("debug");

export function IntroExperience() {
  const track = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  const scroll = useScrollProgress(track);
  const debug = useSyncExternalStore(noop, readDebug, () => false);

  return (
    <main className="relative bg-void">
      <h1 className="sr-only">WORLD PULSE — The World, In Every Pulse</h1>
      <IntroCanvas scroll={scroll} readout={readout} debug={debug} />
      {/* The scroll track: its height is what the user scrolls through. */}
      <div ref={track} style={{ height: `${TRACK_SCREENS * 100}vh` }} aria-hidden />
      {debug && (
        <div
          ref={readout}
          className="pointer-events-none fixed left-3 top-3 z-50 font-mono text-xs text-red-400"
        />
      )}
    </main>
  );
}
