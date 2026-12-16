"use client";

import { useEffect, useRef } from "react";
import {
  makeMeteor,
  makeSky,
  meteorAt,
  nextMeteorDelay,
  skyAngle,
  starPosition,
  twinkle,
  type Meteor,
  type Sky,
} from "@/lib/auth/sky";

const RM = "(prefers-reduced-motion: reduce)";

/**
 * The night sky behind the sign-in: it slowly turns, its stars flicker, a faint Milky Way crosses
 * it and shooting stars streak by (see lib/auth/sky.ts). One canvas, redrawn each frame; with
 * reduced motion it draws a single still sky.
 */
export function Starfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia(RM).matches;

    let sky: Sky | null = null;
    let dpr = 1;
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      // Removed or hidden (0×0): keep the current sky and draw nothing new.
      if (width < 2 || height < 2) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      sky = makeSky(Math.round(width), Math.round(height));
    };
    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (still) draw(performance.now());
    });
    ro.observe(canvas);

    const meteors: { m: Meteor; born: number }[] = [];
    let nextMeteor = performance.now() + 900;

    function drawBand(sky: Sky, angle: number) {
      // The Milky Way: a faint, soft band out from the pole, turning with the sky.
      ctx!.save();
      ctx!.translate(sky.pole.x, sky.pole.y);
      ctx!.rotate(sky.band + angle);
      const half = Math.sin(sky.bandWidth * 1.6) * sky.rMax;
      const g = ctx!.createLinearGradient(0, -half, 0, half);
      g.addColorStop(0, "rgba(190,200,255,0)");
      g.addColorStop(0.5, "rgba(200,208,255,0.055)");
      g.addColorStop(1, "rgba(190,200,255,0)");
      ctx!.fillStyle = g;
      ctx!.beginPath();
      ctx!.moveTo(sky.rMin, 0);
      ctx!.lineTo(sky.rMax, -half);
      ctx!.lineTo(sky.rMax, half);
      ctx!.closePath();
      ctx!.fill();
      ctx!.restore();
    }

    function drawGlint(x: number, y: number, r: number, a: number, color: string) {
      // Soft four-point glint on the brightest stars.
      ctx!.globalAlpha = a * 0.55;
      ctx!.strokeStyle = color;
      ctx!.lineWidth = 0.7;
      ctx!.beginPath();
      ctx!.moveTo(x - r, y);
      ctx!.lineTo(x + r, y);
      ctx!.moveTo(x, y - r);
      ctx!.lineTo(x, y + r);
      ctx!.stroke();
    }

    function draw(now: number) {
      if (!sky) return;
      const t = now / 1000;
      const angle = still ? skyAngle(0) : skyAngle(Date.now());
      const { w, h } = sky;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      drawBand(sky, angle);

      for (const s of sky.stars) {
        const p = starPosition(sky, s, angle);
        if (p.x < -12 || p.x > w + 12 || p.y < -12 || p.y > h + 12) continue;
        const a = Math.min(1, s.alpha * (still ? 1 : twinkle(s, t, p.y, h)));
        ctx!.globalAlpha = a;
        ctx!.fillStyle = s.color;
        if (s.size < 0.9) {
          ctx!.fillRect(p.x - s.size, p.y - s.size, s.size * 2, s.size * 2);
        } else {
          ctx!.beginPath();
          ctx!.arc(p.x, p.y, s.size, 0, Math.PI * 2);
          ctx!.fill();
          if (s.size > 1.4) {
            // A faint halo around bright stars.
            ctx!.globalAlpha = a * 0.18;
            ctx!.beginPath();
            ctx!.arc(p.x, p.y, s.size * 2.6, 0, Math.PI * 2);
            ctx!.fill();
          }
        }
        if (s.spike) drawGlint(p.x, p.y, 3.5 + s.size * 3.2 * a, a, s.color);
      }

      if (!still) {
        if (now >= nextMeteor) {
          meteors.push({ m: makeMeteor(Math.random, w, h), born: now });
          nextMeteor = now + nextMeteorDelay(Math.random) * 1000;
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
          const { m, born } = meteors[i];
          const f = meteorAt(m, (now - born) / 1000);
          if (!f) {
            meteors.splice(i, 1);
            continue;
          }
          const g = ctx!.createLinearGradient(f.head.x, f.head.y, f.tail.x, f.tail.y);
          g.addColorStop(0, `rgba(255,252,240,${f.alpha})`);
          g.addColorStop(0.25, `rgba(235,240,255,${f.alpha * 0.5})`);
          g.addColorStop(1, "rgba(220,230,255,0)");
          ctx!.globalAlpha = 1;
          ctx!.strokeStyle = g;
          ctx!.lineCap = "round";
          ctx!.lineWidth = m.width;
          ctx!.beginPath();
          ctx!.moveTo(f.head.x, f.head.y);
          ctx!.lineTo(f.tail.x, f.tail.y);
          ctx!.stroke();
          // Glowing head.
          const glow = ctx!.createRadialGradient(f.head.x, f.head.y, 0, f.head.x, f.head.y, m.fireball ? 9 : 4);
          glow.addColorStop(0, `rgba(255,250,235,${f.alpha})`);
          glow.addColorStop(1, "rgba(255,250,235,0)");
          ctx!.fillStyle = glow;
          ctx!.beginPath();
          ctx!.arc(f.head.x, f.head.y, m.fireball ? 9 : 4, 0, Math.PI * 2);
          ctx!.fill();
        }
      }
      ctx!.globalAlpha = 1;
    }

    if (still) {
      draw(performance.now());
      return () => ro.disconnect();
    }
    let raf = requestAnimationFrame(function frame(now) {
      draw(now);
      raf = requestAnimationFrame(frame);
    });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 z-0 h-full w-full" />;
}
