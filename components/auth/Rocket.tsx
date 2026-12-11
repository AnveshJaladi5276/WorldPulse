/**
 * A small white rocket drawn pointing right (+x), with animated engine flames behind it.
 * ViewBox 250 × 100: body spans x 50–240, the nozzle is at (50, 50), the rocket's centre at
 * (145, 50). The flight code positions it by that centre.
 */
export const ROCKET_VIEW = { w: 250, h: 100, cx: 145, cy: 50, bodyLength: 190 } as const;

export function RocketArt({ id }: { id: string }) {
  return (
    <svg viewBox={`0 0 ${ROCKET_VIEW.w} ${ROCKET_VIEW.h}`} width="100%" height="100%" aria-hidden overflow="visible">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f4f1ea" />
          <stop offset="1" stopColor="#c9c3b6" />
        </linearGradient>
        <linearGradient id={`${id}-fin`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a3a" />
          <stop offset="1" stopColor="#111111" />
        </linearGradient>
        <radialGradient id={`${id}-glass`} cx="0.38" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#9aa3ad" />
          <stop offset="0.45" stopColor="#2c3137" />
          <stop offset="1" stopColor="#0d0f11" />
        </radialGradient>
        <linearGradient id={`${id}-flame`} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#fff7e0" />
          <stop offset="0.25" stopColor="#ffd27a" />
          <stop offset="0.6" stopColor="#ff8a2b" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ff6a00" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-core`} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#fff1c2" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffb257" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffb257" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Engine glow and flames (behind the body). */}
      <ellipse cx="44" cy="50" rx="34" ry="22" fill={`url(#${id}-glow)`} />
      <path className="wp-flame-slow" d="M53 37 C34 39 14 45 -6 50 C14 55 34 61 53 63 Z" fill={`url(#${id}-flame)`} />
      <path className="wp-flame" d="M53 42.5 C40 44 28 47 16 50 C28 53 40 56 53 57.5 Z" fill={`url(#${id}-core)`} />

      {/* Fins. */}
      <path d="M86 33 L66 8 C62 3 54 5 56 12 L64 37 Z" fill={`url(#${id}-fin)`} />
      <path d="M86 67 L66 92 C62 97 54 95 56 88 L64 63 Z" fill={`url(#${id}-fin)`} />

      {/* Nozzle. */}
      <path d="M50 41 L62 38 L62 62 L50 59 Z" fill="#2a2a2a" />

      {/* Body. */}
      <path
        d="M60 33 C100 22 165 20 203 30 C222 36 236 44 241 50 C236 56 222 64 203 70 C165 80 100 78 60 67 C56 56 56 44 60 33 Z"
        fill={`url(#${id}-body)`}
        stroke="#d9d3c6"
        strokeWidth="1"
      />
      {/* Nose band and seam. */}
      <path d="M206 31 C212 42 212 58 206 69" fill="none" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round" />
      <path d="M96 27 C92 42 92 58 96 73" fill="none" stroke="#d7d0c2" strokeWidth="1.4" />

      {/* Centre fin seen edge-on. */}
      <path d="M70 47.5 L104 48.5 L104 51.5 L70 52.5 Z" fill="#151515" />

      {/* Porthole. */}
      <circle cx="165" cy="50" r="13" fill="#161616" />
      <circle cx="165" cy="50" r="8.5" fill={`url(#${id}-glass)`} />
      <circle cx="162" cy="47" r="2.2" fill="#ffffff" opacity="0.75" />

      {/* Top highlight. */}
      <path d="M100 30 C140 25 180 26 202 33" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}
