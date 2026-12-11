import { ROCKET } from "@/lib/auth/pageTurn";

/**
 * Minimalist line-art rocket (custom SVG, drawn after the supplied reference): pointed nose with a
 * curved band, one round window, two angular fins, a small rectangular exhaust base and three
 * exhaust strokes. Ivory strokes, no fills. Points up; the transition rotates it.
 */
export function RocketIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${ROCKET.w} ${ROCKET.h}`}
      className={className}
      fill="none"
      stroke="#F5F2E9"
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {/* Body: pointed nose, slightly tapering sides. */}
      <path d="M32 6C44 18 48 36 48 56L46.2 100H17.8L16 56C16 36 20 18 32 6Z" />
      {/* Curved dividing line near the nose. */}
      <path d="M19.6 28Q32 36.5 44.4 28" />
      {/* Window. */}
      <circle cx="32" cy="56" r="9" />
      {/* Fins. */}
      <path d="M16.4 67L5.5 80V104L17.4 95" />
      <path d="M47.6 67L58.5 80V104L46.6 95" />
      {/* Exhaust base. */}
      <path d="M22.5 100V110H41.5V100" />
      {/* Exhaust strokes. */}
      <g className="wp-exhaust">
        <path d="M25 117V130" />
        <path d="M32 117V134" />
        <path d="M39 117V130" />
      </g>
    </svg>
  );
}
