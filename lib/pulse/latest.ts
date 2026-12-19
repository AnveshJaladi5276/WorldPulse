import { addDays, localDay, monthName } from "./dates";
import type { Story } from "./types";

/**
 * The default feed is what publishers published on the latest three calendar days (today, yesterday
 * and two days ago, on the reader's own calendar). It is never topped up with older stories.
 */
export const LATEST_DAYS = 3;

export interface DayRange {
  from: string;
  to: string;
}

export const latestWindow = (today: string): DayRange => ({ from: addDays(today, 1 - LATEST_DAYS), to: today });

/** Judged by when the article was published, whatever the date of the event it is about. */
export function inWindow(s: Pick<Story, "publishedAt">, w: DayRange): boolean {
  if (!s.publishedAt) return false;
  const day = localDay(new Date(s.publishedAt));
  return day >= w.from && day <= w.to;
}

/** "16–18 December 2026", "30 November – 2 December 2026". */
export function formatDays({ from, to }: DayRange): string {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  const end = `${d2} ${monthName(m2)} ${y2}`;
  if (from === to) return end;
  if (y1 !== y2) return `${d1} ${monthName(m1)} ${y1} – ${end}`;
  return m1 === m2 ? `${d1}–${end}` : `${d1} ${monthName(m1)} – ${end}`;
}
