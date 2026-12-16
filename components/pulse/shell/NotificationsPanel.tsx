"use client";

import { categoryName } from "@/lib/pulse/data/categories";
import { countryName } from "@/lib/pulse/data/geography";
import { pulseActions, usePulseState, type NotificationPrefs } from "@/lib/pulse/store";
import { usePulse } from "../PulseProvider";

export const NOTIFY_LABELS: [keyof NotificationPrefs, string, string][] = [
  ["breaking", "Breaking news", "Major developments as they are confirmed by sources"],
  ["followedTopics", "Followed topics", "New stories on topics and categories you follow"],
  ["followedCountries", "Followed countries", "Developments in countries you follow"],
  ["eventUpdates", "Event updates", "New reports added to events you are tracking"],
  ["savedStories", "Saved-story updates", "When a story you saved gets a follow-up"],
];

/** Notification centre. No alerts are invented: the list stays empty until live sources exist. */
export function NotificationsPanel() {
  const { follows } = usePulseState();
  const { navigate } = usePulse();
  const watching = [...follows.categories.map((c) => categoryName(c, true)), ...follows.countries.map(countryName), ...follows.topics];
  return (
    <div>
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
        <p className="text-[14px] font-semibold">Notifications</p>
        <button type="button" onClick={() => navigate("my-pulse", { tab: "preferences" })} className="text-[12.5px] text-wp-muted hover:text-wp-fg">
          Settings
        </button>
      </div>
      <div className="px-4 py-6 text-center">
        <p className="text-[14px] text-wp-fg/85">No alerts yet</p>
        <p className="mx-auto mt-1.5 max-w-[19rem] text-[12.5px] leading-relaxed text-wp-muted">
          Alerts start once live news sources are connected. Nothing here is simulated, so this stays empty in the preview.
        </p>
      </div>
      <div className="border-t border-white/[0.08] px-4 py-3">
        <p className="font-label text-[10px] tracking-[0.2em] text-wp-muted uppercase">You&apos;ll be alerted about</p>
        {watching.length ? (
          <p className="mt-1.5 text-[13px] text-wp-fg/80">{watching.slice(0, 8).join(" · ")}</p>
        ) : (
          <p className="mt-1.5 text-[13px] text-wp-muted">Follow categories, countries or topics to get alerts about them.</p>
        )}
      </div>
    </div>
  );
}

export function NotificationPreferences() {
  const { notify } = usePulseState();
  return (
    <ul className="divide-y divide-white/[0.07]">
      {NOTIFY_LABELS.map(([key, label, hint]) => (
        <li key={key} className="flex items-center justify-between gap-4 py-3">
          <div>
            <p className="text-[14px]">{label}</p>
            <p className="text-[12.5px] text-wp-muted">{hint}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={notify[key]}
            aria-label={label}
            onClick={() => pulseActions.setNotify(key, !notify[key])}
            className="relative h-6 w-11 shrink-0 rounded-full border border-white/20 bg-white/[0.06] transition-colors aria-checked:border-wp-fg aria-checked:bg-wp-fg"
          >
            <span aria-hidden className={`absolute top-0.5 size-[18px] rounded-full transition-all ${notify[key] ? "left-[22px] bg-black" : "left-0.5 bg-wp-fg/70"}`} />
          </button>
        </li>
      ))}
    </ul>
  );
}
