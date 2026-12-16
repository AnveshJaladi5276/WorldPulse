import { addDays } from "./dates";

/**
 * Pulse Streak (project brief §9.9): a day counts when the reader finished at least three
 * distinct stories, each read for at least 10 seconds of active, visible time, on their own
 * local calendar day. Re-opening a story the same day never counts twice.
 */
export const STREAK_RULE = { storiesPerDay: 3, secondsPerStory: 10 } as const;

/** day (YYYY-MM-DD, local) → distinct story ids read that day. */
export type ReadLog = Record<string, string[]>;

export function recordRead(log: ReadLog, day: string, storyId: string): ReadLog {
  const list = log[day] ?? [];
  if (list.includes(storyId)) return log;
  return { ...log, [day]: [...list, storyId] };
}

export const dayComplete = (log: ReadLog, day: string) => (log[day]?.length ?? 0) >= STREAK_RULE.storiesPerDay;

/**
 * Consecutive complete days ending today. If today is not complete yet, the streak still stands
 * from yesterday (it is only broken once a whole day passes without completing).
 */
export function currentStreak(log: ReadLog, today: string): number {
  let day = dayComplete(log, today) ? today : addDays(today, -1);
  let n = 0;
  while (dayComplete(log, day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(log: ReadLog): number {
  const days = Object.keys(log).filter((d) => dayComplete(log, d)).sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** The last 7 local days, oldest first, with how many stories were read. */
export function week(log: ReadLog, today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    const read = log[day]?.length ?? 0;
    return { day, read, complete: read >= STREAK_RULE.storiesPerDay };
  });
}

export const totalRead = (log: ReadLog) => Object.values(log).reduce((n, l) => n + l.length, 0);
