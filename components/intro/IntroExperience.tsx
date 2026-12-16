"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IntroController } from "@/lib/intro/introController";
import { AuthPage } from "@/components/auth/AuthPage";
import { StaticIntro } from "./StaticIntro";
import { hasWebGL } from "@/lib/intro/webgl";
import { GLOW_COLOR } from "@/lib/intro/logoConfig";

// WebGL only runs in the browser, so the canvas is excluded from the server render.
const IntroCanvas = dynamic(() => import("./IntroCanvas"), { ssr: false });

/** Screen-heights of scrolling needed to go from the spiral all the way to the login. */
const WHEEL_SCREENS = 4.5;
const TOUCH_SCREENS = 2.8;
const KEY_STEP = 0.06;

const noop = () => () => {};
const readDebug = () => new URLSearchParams(window.location.search).has("debug");
/** `?static` forces the fallback, for testing it on any device. */
const readForceStatic = () => new URLSearchParams(window.location.search).has("static");
const RM = "(prefers-reduced-motion: reduce)";
const subscribeRM = (cb: () => void) => {
  const mq = window.matchMedia(RM);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * Picks the experience: the cinematic 3D intro, or a calm static fallback when the visitor
 * prefers reduced motion or the browser has no WebGL.
 */
export function IntroExperience() {
  const reducedMotion = useSyncExternalStore(subscribeRM, () => window.matchMedia(RM).matches, () => false);
  const webgl = useSyncExternalStore(noop, hasWebGL, () => true);
  const forced = useSyncExternalStore(noop, readForceStatic, () => false);
  if (forced) return <StaticIntro reason="forced" />;
  if (!webgl) return <StaticIntro reason="no-webgl" />;
  if (reducedMotion) return <StaticIntro reason="reduced-motion" />;
  return <CinematicIntro />;
}

/**
 * The opening experience. Scrolling (wheel, touch or keys) drives a virtual progress instead of
 * moving the page: scroll in and the camera flies into the spiral; stop early and it drifts
 * back; finish and it holds on the logo, dives into the L–S gap and opens the login.
 */
function CinematicIntro() {
  const controllerRef = useRef(new IntroController());
  const loginLayerRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLDivElement>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const debug = useSyncExternalStore(noop, readDebug, () => false);

  const onLoginShown = useCallback(() => setLoginOpen(true), []);
  const replay = useCallback(() => {
    controllerRef.current.reset();
    setLoginOpen(false);
  }, []);
  const skip = useCallback(() => controllerRef.current.skip(), []);

  // Debug only (?debug): expose the controller so a frame of the intro can be inspected.
  useEffect(() => {
    if (!debug) return;
    const w = window as Window & { __introController?: IntroController };
    w.__introController = controllerRef.current;
    return () => {
      delete w.__introController;
    };
  }, [debug]);

  useEffect(() => {
    const c = controllerRef.current;
    let touchY: number | null = null;
    // The upward gesture drives the intro (wheel deltaY > 0 or a finger swiping up, as the user
    // tested on their device); the opposite direction does nothing. Once the login is open,
    // scrolling behaves normally (a tall login can scroll on small screens).
    const passThrough = () => loginOpen;
    const advance = (delta: number) => c.push(delta);
    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      const delta = (e.deltaY * unit) / (WHEEL_SCREENS * window.innerHeight);
      if (passThrough()) return;
      e.preventDefault();
      advance(-delta);
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (y == null || touchY == null) return;
      const delta = (touchY - y) / (TOUCH_SCREENS * window.innerHeight);
      touchY = y;
      if (passThrough()) return;
      e.preventDefault();
      advance(-delta);
    };
    const onKey = (e: KeyboardEvent) => {
      if (loginOpen) return;
      if (e.target instanceof Element && e.target.closest("button, a, input")) return;
      if (["ArrowUp", "PageUp"].includes(e.key)) c.push(-KEY_STEP);
      else return;
      e.preventDefault();
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKey);
    };
  }, [loginOpen]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-void" style={{ touchAction: loginOpen ? "auto" : "none" }}>
      <h1 className="sr-only">WORLD PULSE — The World, In Every Pulse</h1>

      {!loginOpen && (
        <button
          type="button"
          onClick={skip}
          className="sr-only z-50 rounded-full bg-cream px-4 py-2 text-sm font-semibold text-void focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
        >
          Skip intro
        </button>
      )}

      <IntroCanvas
        controllerRef={controllerRef}
        loginLayerRef={loginLayerRef}
        veilRef={veilRef}
        hintRef={hintRef}
        readoutRef={readoutRef}
        onLoginShown={onLoginShown}
        paused={loginOpen}
        reducedMotion={false}
        debug={debug}
      />

      <div
        ref={hintRef}
        className="pointer-events-none fixed inset-x-0 bottom-8 flex flex-col items-center gap-2 text-xs tracking-[0.3em] text-cream/70 uppercase"
        aria-hidden
      >
        <span>Scroll up to enter</span>
        <span className="block h-8 w-px animate-pulse bg-cream/50" />
      </div>

      {/* The light at the end of the L–S channel washing over the screen; the sign-in fades in over it. */}
      <div
        ref={veilRef}
        className="pointer-events-none fixed inset-0"
        style={{ opacity: 0, background: `radial-gradient(circle at 50% 50%, #FFF4E0 0%, ${GLOW_COLOR} 75%, #E9B160 100%)` }}
        aria-hidden
      />

      {/* Sign-in page: faded in by the scene over the light at the end of the L–S channel. */}
      <div
        ref={loginLayerRef}
        className="fixed inset-0 overflow-y-auto"
        style={{ opacity: 0, visibility: "hidden" }}
        inert={!loginOpen}
        aria-hidden={!loginOpen}
      >
        <AuthPage active={loginOpen} onReplay={replay} />
      </div>

      {debug && (
        <div ref={readoutRef} className="pointer-events-none fixed top-3 left-3 z-50 font-mono text-xs text-red-400" />
      )}
    </main>
  );
}
