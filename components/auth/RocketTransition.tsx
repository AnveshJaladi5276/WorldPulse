"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { FLIGHT, flightFrame, type FlightFrame, type FlightGeometry } from "@/lib/auth/rocketFlight";
import { ROCKET_VIEW, RocketArt } from "./Rocket";

interface RocketTransitionProps {
  /** The real OTP card: carried in by the rocket, then left interactive in place. */
  panelRef: RefObject<HTMLDivElement | null>;
  /** The sign-in card that moves away. */
  outgoingRef: RefObject<HTMLDivElement | null>;
  /** Elements marked [data-brand] inside this root dim while the rocket passes. */
  brandRootRef: RefObject<HTMLElement | null>;
  /** The panel has landed: make it interactive. */
  onLanded: () => void;
  /** Smoke and light have faded: the overlay can be removed. */
  onFinished: () => void;
}

/** Motion-blur echoes of the rocket: how far behind (ms) and how visible. */
const ECHOES = [
  { lag: 20, opacity: 0.22 },
  { lag: 42, opacity: 0.1 },
];

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r0: number;
  r1: number;
  age: number;
  life: number;
  spin: number;
}

/**
 * The rocket transition. One animation loop drives everything from the pure `flightFrame`
 * choreography: the rocket (with flame flicker and motion-blur echoes), its smoke trail, the
 * light streak that ties the OTP panel to it, the real OTP card riding in and landing, and the
 * sign-in card leaving. Styles are written directly to the elements — no React renders per frame.
 */
export function RocketTransition({ panelRef, outgoingRef, brandRootRef, onLanded, onFinished }: RocketTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rocketRefs = useRef<(HTMLDivElement | null)[]>([]);
  const streakRef = useRef<SVGSVGElement>(null);
  const callbacks = useRef({ onLanded, onFinished });
  useLayoutEffect(() => {
    callbacks.current = { onLanded, onFinished };
  });

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const canvas = canvasRef.current;
    const streak = streakRef.current;
    if (!panel || !canvas || !streak) return;
    const outgoing = outgoingRef.current;
    const brand = Array.from(brandRootRef.current?.querySelectorAll<HTMLElement>("[data-brand]") ?? []);

    // Geometry: the panel's final place, measured before any transform is applied.
    panel.style.transform = "";
    const r = panel.getBoundingClientRect();
    let geom: FlightGeometry = { w: window.innerWidth, h: window.innerHeight, target: { x: r.left, y: r.top, width: r.width, height: r.height } };

    // Smoke canvas.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sizeCanvas = () => {
      canvas.width = Math.round(geom.w * dpr);
      canvas.height = Math.round(geom.h * dpr);
    };
    sizeCanvas();
    const ctx = canvas.getContext("2d");
    const css = getComputedStyle(document.documentElement);
    const smokeRgb = css.getPropertyValue("--wp-smoke").trim() || "255 255 255";
    const shadeRgb = css.getPropertyValue("--wp-smoke-shade").trim() || "196 186 168";
    const sprite = (rgb: string) => {
      const s = document.createElement("canvas");
      s.width = s.height = 128;
      const g = s.getContext("2d")!;
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      const [cr, cg, cb] = rgb.split(/\s+/);
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},1)`);
      grad.addColorStop(0.45, `rgba(${cr},${cg},${cb},0.55)`);
      grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      return s;
    };
    const puffLight = sprite(smokeRgb);
    const puffShade = sprite(shadeRgb);
    const puffs: Puff[] = [];

    // Block page scrolling while the panel is in flight (it would move the landing spot).
    const block = (e: Event) => e.preventDefault();
    window.addEventListener("wheel", block, { passive: false, capture: true });
    window.addEventListener("touchmove", block, { passive: false, capture: true });

    let t0 = -1;
    let last = 0;
    let landed = false;
    let skipTo = -1;
    const onResize = () => {
      // The landing spot moved: finish the flight now rather than land in the wrong place.
      skipTo = FLIGHT.duration;
      geom = { ...geom, w: window.innerWidth, h: window.innerHeight };
      sizeCanvas();
    };
    window.addEventListener("resize", onResize);

    const placeRocket = (el: HTMLDivElement | null, f: FlightFrame, opacity: number) => {
      if (!el) return;
      const k = (f.rocket.size * 1.25) / ROCKET_VIEW.bodyLength;
      const w = ROCKET_VIEW.w * k;
      const h = ROCKET_VIEW.h * k;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.style.transformOrigin = `${ROCKET_VIEW.cx * k}px ${ROCKET_VIEW.cy * k}px`;
      el.style.transform = `translate3d(${f.rocket.x - ROCKET_VIEW.cx * k}px, ${f.rocket.y - ROCKET_VIEW.cy * k}px, 0) rotate(${f.rocket.angle}rad)`;
      el.style.opacity = String(opacity);
    };

    const apply = (time: number) => {
      const f = flightFrame(time, geom);
      placeRocket(rocketRefs.current[0], f, 1);
      ECHOES.forEach((e, i) => placeRocket(rocketRefs.current[i + 1], flightFrame(Math.max(0, time - e.lag), geom), e.opacity * Math.min(1, f.rocket.speed / 1.2)));

      if (!landed) {
        const p = f.panel;
        panel.style.transformOrigin = "50% 50%";
        panel.style.transform = `perspective(1100px) translate3d(${p.tx}px, ${p.ty}px, 0) rotate(${p.rotate}deg) rotateY(${p.tiltY}deg) rotateX(${p.tiltX}deg) scale(${p.scale})`;
        panel.style.opacity = String(p.opacity);
        panel.style.boxShadow = `0 0 ${90 * p.glow}px ${12 * p.glow}px rgb(255 176 92 / ${0.38 * p.glow}), var(--wp-shadow)`;
        if (outgoing) {
          const o = f.outgoing;
          outgoing.style.transform = `translate3d(${o.tx}px, ${o.ty}px, 0) scale(${o.scale})`;
          outgoing.style.opacity = String(o.opacity);
          outgoing.style.filter = `blur(${o.blur}px)`;
        }
        brand.forEach((b) => (b.style.opacity = String(f.brandOpacity)));
      }

      // Light streak: a soft warm beam from the panel's leading corner to the engine.
      const s = f.streak;
      streak.style.opacity = String(s.opacity);
      streak.querySelectorAll("line").forEach((l) => {
        l.setAttribute("x1", String(s.x1));
        l.setAttribute("y1", String(s.y1));
        l.setAttribute("x2", String(s.x2));
        l.setAttribute("y2", String(s.y2));
      });
      const grad = streak.querySelector("linearGradient");
      grad?.setAttribute("x1", String(s.x1));
      grad?.setAttribute("y1", String(s.y1));
      grad?.setAttribute("x2", String(s.x2));
      grad?.setAttribute("y2", String(s.y2));
      return f;
    };

    const step = (dt: number, f: FlightFrame | null) => {
      if (!ctx) return;
      if (f?.smoke) {
        const dir = { x: Math.cos(f.rocket.angle), y: Math.sin(f.rocket.angle) };
        const n = Math.max(1, Math.round(dt / 6));
        for (let i = 0; i < n; i++) {
          const a = i / n;
          const size = f.rocket.size;
          puffs.push({
            x: f.nozzle.x - dir.x * f.rocket.speed * dt * a + (Math.random() - 0.5) * size * 0.12,
            y: f.nozzle.y - dir.y * f.rocket.speed * dt * a + (Math.random() - 0.5) * size * 0.12,
            vx: -dir.x * 0.05 + (Math.random() - 0.5) * 0.05,
            vy: -dir.y * 0.05 + (Math.random() - 0.5) * 0.05 + 0.012,
            r0: size * (0.1 + Math.random() * 0.06),
            r1: size * (0.75 + Math.random() * 0.6),
            age: 0,
            life: 1100 + Math.random() * 700,
            spin: Math.random(),
          });
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, geom.w, geom.h);
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          puffs.splice(i, 1);
          continue;
        }
        const k = p.age / p.life;
        const drag = Math.exp(-dt / 600);
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const rad = p.r0 + (p.r1 - p.r0) * (1 - (1 - k) ** 2.2);
        const alpha = 0.5 * (1 - k) ** 1.7 * Math.min(1, p.age / 60);
        ctx.globalAlpha = alpha * 0.45;
        ctx.drawImage(puffShade, p.x - rad + rad * 0.14, p.y - rad + rad * 0.2, rad * 2, rad * 2);
        ctx.globalAlpha = alpha;
        ctx.drawImage(puffLight, p.x - rad, p.y - rad, rad * 2, rad * 2);
      }
      ctx.globalAlpha = 1;
    };

    const finishLanding = () => {
      landed = true;
      panel.style.transform = "";
      panel.style.opacity = "";
      panel.style.boxShadow = "";
      panel.style.transformOrigin = "";
      brand.forEach((b) => (b.style.opacity = ""));
      window.removeEventListener("wheel", block, { capture: true });
      window.removeEventListener("touchmove", block, { capture: true });
      callbacks.current.onLanded();
    };

    // Development aid: ?flightAt=<ms> draws the flight at that moment and holds it.
    const freezeParam = process.env.NODE_ENV === "production" ? null : new URLSearchParams(window.location.search).get("flightAt");
    const freezeAt = freezeParam === null ? -1 : Number(freezeParam) || 0;

    // First frame before paint: the panel starts off-screen, never flashing in its final place.
    apply(0);

    if (freezeAt >= 0) {
      // Inspection mode: simulate up to that moment in fixed steps, draw it and hold.
      for (let time = 16; time <= freezeAt; time += 16) step(16, flightFrame(time, geom));
      apply(Math.min(freezeAt, FLIGHT.duration));
      return () => {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("wheel", block, { capture: true });
        window.removeEventListener("touchmove", block, { capture: true });
      };
    }

    let raf = requestAnimationFrame(function tick(now) {
      if (t0 < 0) {
        t0 = now;
        last = now;
      }
      if (skipTo >= 0) {
        t0 = now - skipTo;
        skipTo = -1;
      }
      const time = now - t0;
      const dt = Math.min(48, now - last);
      last = now;
      const f = time <= FLIGHT.duration + 100 ? apply(Math.min(time, FLIGHT.duration)) : null;
      step(dt, f);
      if (!landed && time >= FLIGHT.duration) finishLanding();
      if (landed && puffs.length === 0 && time > FLIGHT.duration) {
        callbacks.current.onFinished();
        return;
      }
      raf = requestAnimationFrame(tick);
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("wheel", block, { capture: true });
      window.removeEventListener("touchmove", block, { capture: true });
      if (!landed) {
        panel.style.transform = panel.style.opacity = panel.style.boxShadow = panel.style.transformOrigin = "";
        brand.forEach((b) => (b.style.opacity = ""));
      }
    };
  }, [panelRef, outgoingRef, brandRootRef]);

  return (
    <>
      {/* Smoke sits behind the page content (the panel and text stay readable); the rocket and
          light streak fly in front. The page content is lifted above it with z-[1]. */}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      <svg ref={streakRef} className="absolute inset-0 h-full w-full" style={{ opacity: 0 }}>
        <defs>
          <linearGradient id="wp-streak" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#ffd08a" stopOpacity="0.15" />
            <stop offset="0.55" stopColor="#ffc06a" stopOpacity="0.85" />
            <stop offset="1" stopColor="#fff6e2" stopOpacity="1" />
          </linearGradient>
          <filter id="wp-streak-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <line stroke="url(#wp-streak)" strokeWidth="22" strokeLinecap="round" filter="url(#wp-streak-blur)" opacity="0.55" />
        <line stroke="url(#wp-streak)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      {[0, ...ECHOES.map((_, i) => i + 1)]
        .reverse()
        .map((i) => (
          <div
            key={i}
            ref={(el) => {
              rocketRefs.current[i] = el;
            }}
            className="absolute top-0 left-0 will-change-transform"
            style={{ opacity: 0, filter: i > 0 ? "blur(1.5px)" : undefined }}
          >
            <RocketArt id={`wp-rocket-${i}`} />
          </div>
        ))}
    </div>
    </>
  );
}
