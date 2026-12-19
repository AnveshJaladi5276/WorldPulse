"use client";

import dynamic from "next/dynamic";
import { useRef, useSyncExternalStore } from "react";
import { useDeviceTier } from "@/hooks/useDeviceTier";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { hasWebGL } from "@/lib/intro/webgl";
import type { GlobeHandle } from "./EarthCanvas";

// The 3D scene (three.js + textures) loads after the page is interactive, never on the server.
const EarthCanvas = dynamic(() => import("./EarthCanvas"), { ssr: false });

const noop = () => () => {};

/** true / false once known on the client; null during server render. */
export const useWebGLSupport = () => useSyncExternalStore(noop, hasWebGL, () => null);

/**
 * Fixed, full-screen Earth behind the whole dashboard. The globe takes drags directly; page content
 * sits above it. Without WebGL a still image of Earth is shown instead.
 */
export function EarthBackground({ centerY = 0.62, controls = true }: { centerY?: number; controls?: boolean }) {
  const tier = useDeviceTier();
  const reducedMotion = useReducedMotion();
  const webgl = useWebGLSupport();
  const handle = useRef<GlobeHandle | null>(null);
  const debug = useSyncExternalStore(noop, () => new URLSearchParams(location.search).has("debug"), () => false);

  return (
    <>
      <div className="fixed inset-0 z-0 bg-black" data-globe>
        {webgl === false ? (
          <StaticEarth centerY={centerY} />
        ) : webgl ? (
          <EarthCanvas tier={tier} reducedMotion={reducedMotion} handleRef={handle} centerY={centerY} debug={debug} />
        ) : null}
      </div>
      {webgl && controls && (
        <div data-arrival-hide data-globe-zoom className="fixed right-4 bottom-4 z-30 flex flex-col overflow-hidden rounded-full border border-wp-line bg-black/55 backdrop-blur-sm sm:right-6 sm:bottom-6">
          <ZoomButton label="Zoom in to Earth" onClick={() => handle.current?.zoom(1)}>
            +
          </ZoomButton>
          <span aria-hidden className="mx-2 h-px bg-wp-line" />
          <ZoomButton label="Zoom out from Earth" onClick={() => handle.current?.zoom(-1)}>
            −
          </ZoomButton>
          <span aria-hidden className="mx-2 h-px bg-wp-line" />
          <ZoomButton label="Reset Earth view" onClick={() => handle.current?.reset()}>
            <span className="text-[14px]">⟲</span>
          </ZoomButton>
        </div>
      )}
    </>
  );
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="wp-touch grid size-10 place-items-center text-lg leading-none text-wp-fg/80 transition-colors hover:bg-white/8 hover:text-wp-fg focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-wp-fg/60"
    >
      {children}
    </button>
  );
}

/** No WebGL: a still, shaded picture of Earth in the same place. */
function StaticEarth({ centerY }: { centerY: number }) {
  return (
    <div
      className="absolute left-1/2 aspect-square w-[min(84vh,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full shadow-[0_0_80px_10px_rgb(70_130_255/0.22)]"
      style={{ top: `${centerY * 100}%` }}
    >
      <div
        className="absolute inset-0 bg-cover"
        style={{ backgroundImage: "url(/assets/earth/sm-day.webp)", backgroundSize: "200% 100%", backgroundPosition: "62% 50%" }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_32%_35%,transparent_30%,rgb(0_0_0/0.55)_68%,rgb(0_0_0/0.92)_100%)]" />
    </div>
  );
}
