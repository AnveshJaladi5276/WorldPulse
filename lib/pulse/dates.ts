import type { FuzzyDate } from "./types";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONTHS.map((m) => m.slice(0, 3));

export const monthName = (m: number, short = false) => (short ? MON : MONTHS)[m - 1] ?? String(m);

/** First day the date could refer to (YYYY-MM-DD). */
export function startOf(d: FuzzyDate): string {
  if (d.precision === "day") return d.value;
  if (d.precision === "month") return `${d.value}-01`;
  return `${d.value}-01-01`;
}

/** Last day the date could refer to (YYYY-MM-DD). */
export function endOf(d: FuzzyDate): string {
  if (d.precision === "day") return d.value;
  if (d.precision === "month") {
    const [y, m] = d.value.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${d.value}-${String(last).padStart(2, "0")}`;
  }
  return `${d.value}-12-31`;
}

/** Shows only the precision that is known: "12 Dec 2015", "July 2010", "1970". */
export function formatFuzzy(d: FuzzyDate, long = false): string {
  const [y, m, day] = d.value.split("-").map(Number);
  if (d.precision === "year") return String(y);
  if (d.precision === "month") return `${monthName(m)} ${y}`;
  return `${day} ${monthName(m, !long)} ${y}`;
}

export function formatRange(start: FuzzyDate, end?: FuzzyDate): string {
  if (!end || end.value === start.value) return formatFuzzy(start);
  const [y1, m1] = start.value.split("-");
  const [y2, m2] = end.value.split("-");
  if (start.precision === "day" && end.precision === "day" && y1 === y2) {
    const d1 = Number(start.value.slice(8));
    if (m1 === m2) return `${d1}–${formatFuzzy(end)}`;
    return `${d1} ${monthName(Number(m1), true)} – ${formatFuzzy(end)}`;
  }
  return `${formatFuzzy(start)} – ${formatFuzzy(end)}`;
}

export const yearOf = (d: FuzzyDate) => Number(d.value.slice(0, 4));

/** Local calendar day as YYYY-MM-DD (the streak counts the reader's own days). */
export function localDay(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n));
}
