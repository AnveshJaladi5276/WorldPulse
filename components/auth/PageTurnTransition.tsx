"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { ROCKET, TURN, clipPathFor, roundedPath, turnFrame, type TurnFrame } from "@/lib/auth/pageTurn";
import { RocketIcon } from "./RocketIcon";

interface PageTurnTransitionProps {
  /** The sign-in page sheet lying on top of the code page; it is turned away. */
  sheetRef: RefObject<HTMLDivElement | null>;
  /** The page has been turned: remove the sheet and make the code page interactive. */
  onDone: () => void;
}

/**
 * The rocket-powered page turn. One animation loop applies the pure `turnFrame` geometry:
 * the sign-in sheet is clipped to its still-flat part, the lifted part is drawn folded back over
 * the crease (back of the page, with a soft shadow beneath), and the line-art rocket holds the
 * page corner while it flies from the bottom-left to the top-right. No React renders per frame.
 */
export function PageTurnTransition({ sheetRef, onDone }: PageTurnTransitionProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const rocketRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  useLayoutEffect(() => {
    doneRef.current = onDone;
  });

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const svg = svgRef.current;
    const rocket = rocketRef.current;
    if (!sheet || !svg || !rocket) return;
    const $ = <T extends Element>(sel: string) => svg.querySelector<T>(sel)!;
    const flap = $<SVGPathElement>("[data-flap]");
    const shadow = $<SVGPathElement>("[data-shadow]");
    const flapGrad = $<SVGLinearGradientElement>("#wp-flap-grad");
    const shadowGrad = $<SVGLinearGradientElement>("#wp-shadow-grad");
    const trailGrad = $<SVGLinearGradientElement>("#wp-trail-grad");
    const trails = svg.querySelectorAll<SVGLineElement>("[data-trail]");

    let geom = { w: window.innerWidth, h: window.innerHeight };
    // The sheet lies over the whole page; the geometry is in viewport coordinates.
    const r = sheet.getBoundingClientRect();
    const offset = { x: r.left, y: r.top };

    // Scrolling would move the page under the fold: hold it still for the two seconds.
    const block = (e: Event) => e.preventDefault();
    window.addEventListener("wheel", block, { passive: false, capture: true });
    window.addEventListener("touchmove", block, { passive: false, capture: true });
    let skipTo = -1;
    const onResize = () => {
      geom = { w: window.innerWidth, h: window.innerHeight };
      skipTo = TURN.duration;
    };
    window.addEventListener("resize", onResize);

    const setGrad = (g: SVGLinearGradientElement, x1: number, y1: number, x2: number, y2: number) => {
      g.setAttribute("x1", x1.toFixed(1));
      g.setAttribute("y1", y1.toFixed(1));
      g.setAttribute("x2", x2.toFixed(1));
      g.setAttribute("y2", y2.toFixed(1));
    };

    const apply = (time: number): TurnFrame => {
      const f = turnFrame(time, geom);
      sheet.style.clipPath = clipPathFor(f.sheet, offset);

      // Back of the lifted page: bright where it bends at the crease, darker towards the corner.
      flap.setAttribute("d", roundedPath(f.flap, Math.min(22, f.p * 0.08)));
      setGrad(flapGrad, f.crease.x, f.crease.y, f.tip.x, f.tip.y);

      // Soft shadow the lifted page casts on the code page, just behind the crease.
      const sw = f.shadowWidth;
      shadow.setAttribute("d", f.revealed.length ? roundedPath(f.revealed.map((v) => ({ ...v, crease: true })), 0) : "");
      setGrad(shadowGrad, f.crease.x, f.crease.y, f.crease.x - f.u.x * sw, f.crease.y - f.u.y * sw);

      // Rocket: its exhaust base holds the page corner.
      const scale = f.rocket.height / ROCKET.h;
      rocket.style.width = `${ROCKET.w * scale}px`;
      rocket.style.height = `${f.rocket.height}px`;
      rocket.style.transformOrigin = `${ROCKET.anchorX * scale}px ${ROCKET.anchorY * scale}px`;
      rocket.style.transform = `translate3d(${f.rocket.x - ROCKET.anchorX * scale}px, ${f.rocket.y - ROCKET.anchorY * scale}px, 0) rotate(${f.rocket.angle}deg)`;
      rocket.style.visibility = f.rocket.visible ? "visible" : "hidden";

      // Restrained glow trail.
      const t = f.trail;
      trails.forEach((l) => {
        l.setAttribute("x1", t.x1.toFixed(1));
        l.setAttribute("y1", t.y1.toFixed(1));
        l.setAttribute("x2", t.x2.toFixed(1));
        l.setAttribute("y2", t.y2.toFixed(1));
      });
      setGrad(trailGrad, t.x1, t.y1, t.x2, t.y2);
      svg.style.setProperty("--trail", t.opacity.toFixed(3));
      return f;
    };

    const cleanup = () => {
      window.removeEventListener("wheel", block, { capture: true });
      window.removeEventListener("touchmove", block, { capture: true });
      window.removeEventListener("resize", onResize);
    };

    // First frame before paint: the whole sign-in page still in place, rocket outside the corner.
    apply(0);

    // Development aid: ?flightAt=<ms> draws the turn at that moment and holds it.
    const freezeParam = process.env.NODE_ENV === "production" ? null : new URLSearchParams(window.location.search).get("flightAt");
    if (freezeParam !== null) {
      apply(Math.min(TURN.duration, Number(freezeParam) || 0));
      return cleanup;
    }

    let t0 = -1;
    let raf = requestAnimationFrame(function tick(now) {
      if (t0 < 0) t0 = now;
      if (skipTo >= 0) {
        t0 = now - skipTo;
        skipTo = -1;
      }
      const time = now - t0;
      apply(Math.min(time, TURN.duration));
      if (time >= TURN.duration) {
        cleanup();
        doneRef.current();
        return;
      }
      raf = requestAnimationFrame(tick);
    });

    return () => {
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [sheetRef]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      <svg ref={svgRef} className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="wp-flap-grad" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#4a4741" />
            <stop offset="0.05" stopColor="#2c2a26" />
            <stop offset="0.4" stopColor="#1b1a17" />
            <stop offset="1" stopColor="#24221f" />
          </linearGradient>
          <linearGradient id="wp-shadow-grad" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#000" stopOpacity="0.85" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wp-trail-grad" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#F5F2E9" stopOpacity="0.75" />
            <stop offset="1" stopColor="#F5F2E9" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path data-shadow fill="url(#wp-shadow-grad)" />
        <path data-flap fill="url(#wp-flap-grad)" stroke="#F5F2E9" strokeOpacity="0.28" strokeWidth="1" strokeLinejoin="round" />
        <g style={{ opacity: "var(--trail, 0)" }}>
          <line data-trail stroke="url(#wp-trail-grad)" strokeWidth="9" strokeLinecap="round" opacity="0.18" />
          <line data-trail stroke="url(#wp-trail-grad)" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>
      <div ref={rocketRef} className="absolute top-0 left-0 will-change-transform" style={{ visibility: "hidden" }}>
        <RocketIcon className="block h-full w-full overflow-visible" />
      </div>
    </div>
  );
}
