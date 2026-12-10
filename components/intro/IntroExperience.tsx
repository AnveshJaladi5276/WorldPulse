"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IntroController } from "@/lib/intro/introController";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { StaticIntro } from "./StaticIntro";
import { hasWebGL } from "@/lib/intro/webgl";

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

  useEffect(() => {
    const c = controllerRef.current;
    const layer = loginLayerRef.current;
    let touchY: number | null = null;
    // On the login page, forward scrolling (and scrolling inside a tall login on small screens)
    // behaves normally; scrolling back up from the top reverses out of the login.
    const passThrough = (delta: number) => loginOpen && (delta > 0 || (layer?.scrollTop ?? 0) > 0);
    const goBack = (delta: number) => {
      c.push(delta);
      if (loginOpen && delta < 0) setLoginOpen(false);
    };
    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      const delta = (e.deltaY * unit) / (WHEEL_SCREENS * window.innerHeight);
      if (passThrough(delta)) return;
      e.preventDefault();
      goBack(delta);
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (y == null || touchY == null) return;
      const delta = (touchY - y) / (TOUCH_SCREENS * window.innerHeight);
      touchY = y;
      if (passThrough(delta)) return;
      e.preventDefault();
      goBack(delta);
    };
    const onKey = (e: KeyboardEvent) => {
      if (loginOpen) return;
      if ((e.target as HTMLElement | null)?.closest("button, a, input")) return;
      if (["ArrowDown", "PageDown", " "].includes(e.key)) c.push(KEY_STEP);
      else if (["ArrowUp", "PageUp"].includes(e.key)) c.push(-KEY_STEP);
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
        <span>Scroll to enter</span>
        <span className="block h-8 w-px animate-pulse bg-cream/50" />
      </div>

      {/* Login: faded in by the scene as the camera emerges inside the L–S gap. */}
      <div
        ref={loginLayerRef}
        className="fixed inset-0 overflow-y-auto"
        style={{ opacity: 0, visibility: "hidden", background: "radial-gradient(ellipse at center, rgba(0,0,0,0.82) 35%, rgba(0,0,0,0.45) 100%)" }}
        inert={!loginOpen}
        aria-hidden={!loginOpen}
      >
        <div className="flex min-h-full items-center justify-center">
          <LoginScreen active={loginOpen} onReplay={replay} />
        </div>
      </div>

      {debug && (
        <div ref={readoutRef} className="pointer-events-none fixed top-3 left-3 z-50 font-mono text-xs text-red-400" />
      )}
    </main>
  );
}
