/** Quiet field of dots and four-point sparkles behind the sign-in page. Deterministic (seeded), so server and browser agree. */

interface Star {
  x: number; // % of width
  y: number; // % of height
  size: number; // px
  sparkle: boolean;
  opacity: number;
  delay: number; // s
  period: number; // s
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeStars(): Star[] {
  const rnd = seeded(20261211);
  const stars: Star[] = [];
  for (let i = 0; i < 34; i++) {
    const sparkle = i < 9;
    let x = rnd() * 100;
    // Keep the big sparkles out of the centre column, where the logo and card sit.
    if (sparkle && x > 30 && x < 70) x = x < 50 ? x - 24 : x + 24;
    stars.push({
      x,
      y: rnd() * 100,
      size: sparkle ? 11 + rnd() * 13 : 1.4 + rnd() * 1.8,
      sparkle,
      opacity: sparkle ? 0.75 + rnd() * 0.25 : 0.35 + rnd() * 0.55,
      delay: -rnd() * 5,
      period: 2.2 + rnd() * 3.3,
    });
  }
  return stars;
}

const STARS = makeStars();
const SPARKLE = "M10 0C10.7 6.3 13.7 9.3 20 10 13.7 10.7 10.7 13.7 10 20 9.3 13.7 6.3 10.7 0 10 6.3 9.3 9.3 6.3 10 0Z";

export function Starfield() {
  return (
    <div aria-hidden className="wp-stars pointer-events-none absolute inset-0 z-0 overflow-hidden text-wp-fg">
      {STARS.map((s, i) => {
        const style = {
          left: `${s.x}%`,
          top: `${s.y}%`,
          width: s.size,
          height: s.size,
          ["--o" as string]: s.opacity,
          animationDelay: `${s.delay}s`,
          animationDuration: `${s.period}s`,
        };
        return s.sparkle ? (
          <svg key={i} viewBox="0 0 20 20" className="wp-twinkle absolute -translate-1/2" style={style}>
            <path d={SPARKLE} fill="currentColor" />
          </svg>
        ) : (
          <span key={i} className="wp-twinkle absolute -translate-1/2 rounded-full bg-current" style={style} />
        );
      })}
    </div>
  );
}
