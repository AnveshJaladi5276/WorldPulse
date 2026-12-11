"use client";

import { useSyncExternalStore } from "react";
import { readTheme, setTheme, subscribeTheme, type ThemeChoice } from "@/lib/theme/theme";

const OPTIONS: { value: ThemeChoice; label: string; icon: React.ReactNode }[] = [
  {
    value: "auto",
    label: "Auto",
    icon: (
      <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5">
        <rect x="1.75" y="2.5" width="12.5" height="8.5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M5.5 13.75h5M8 11v2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    value: "light",
    label: "Light",
    icon: (
      <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5">
        <circle cx="8" cy="8" r="2.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path
          d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: (
      <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5">
        <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    ),
  },
];

/** Auto / Light / Dark. The choice is saved and applies to every screen. */
export function ThemeSelector({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "auto" as ThemeChoice);
  return (
    <div role="radiogroup" aria-label="Colour theme" className={`inline-flex items-center gap-0.5 rounded-full bg-wp-soft/70 p-1 text-xs ${className}`}>
      {OPTIONS.map((o) => {
        const active = theme === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(o.value)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-wp-fg/40 focus-visible:outline-none ${
              active ? "bg-wp-card font-semibold text-wp-fg shadow-[var(--wp-shadow)]" : "text-wp-muted hover:text-wp-fg"
            }`}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
