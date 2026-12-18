/**
 * Dates typed into the search bar: "26 December 2004", "Dec 2015", "15/08/2010", "2004-12-26",
 * "1990s", "20 July" (any year), "yesterday". Numeric dates are read day first.
 */
export interface DateQuery {
  /** What is left of the search once the date is taken out. */
  rest: string;
  /** Inclusive ISO days; stories overlapping the range match. */
  from?: string;
  to?: string;
  /** "-MM-DD": this day in any year. */
  monthDay?: string;
  /** Bare years ("World Cup 2014"): the story's date or its text may match. */
  years: string[];
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\.?";
const YEAR = "((?:19|20)\\d{2})";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";

const pad = (n: number | string) => String(n).padStart(2, "0");
const monthNo = (name: string) => MONTHS.findIndex((m) => m.startsWith(name.slice(0, 3))) + 1;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The whole month a day is in (used to widen a search that found nothing on the day). */
export function monthSpan(day: string): { from: string; to: string } {
  const [y, m] = day.split("-").map(Number);
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${lastDay(y, m)}` };
}

type Span = Pick<DateQuery, "from" | "to" | "monthDay">;

function oneDay(y: string | undefined, m: number, d: number): Span | null {
  // 2000 is a leap year, so 29 February is accepted when no year is given.
  if (m < 1 || m > 12 || d < 1 || d > lastDay(y ? Number(y) : 2000, m)) return null;
  if (!y) return { monthDay: `-${pad(m)}-${pad(d)}` };
  const day = `${y}-${pad(m)}-${pad(d)}`;
  return { from: day, to: day };
}

const wholeMonth = (y: string, m: number): Span | null => (m < 1 || m > 12 ? null : monthSpan(`${y}-${pad(m)}-01`));

const PATTERNS: [RegExp, (m: RegExpMatchArray, today: Date) => Span | null][] = [
  [new RegExp(`\\b${YEAR}[-/.](\\d{1,2})[-/.](\\d{1,2})\\b`), (m) => oneDay(m[1], Number(m[2]), Number(m[3]))],
  [new RegExp(`\\b(\\d{1,2})[-/.](\\d{1,2})[-/.]${YEAR}\\b`), (m) => oneDay(m[3], Number(m[2]), Number(m[1]))],
  [new RegExp(`(?<![-\\p{L}\\d])${DAY}\\s+(?:of\\s+)?${MONTH},?(?:\\s+${YEAR})?(?![\\p{L}\\d])`, "u"), (m) => oneDay(m[3], monthNo(m[2]), Number(m[1]))],
  [new RegExp(`\\b${MONTH}\\s+${DAY}(?:,?\\s+${YEAR})?(?![\\p{L}\\d])`, "u"), (m) => oneDay(m[3], monthNo(m[1]), Number(m[2]))],
  [new RegExp(`\\b${MONTH},?\\s+${YEAR}\\b`), (m) => wholeMonth(m[2], monthNo(m[1]))],
  [new RegExp(`\\b${YEAR}-(\\d{2})\\b`), (m) => wholeMonth(m[1], Number(m[2]))],
  [/\b((?:19|20)\d)0s\b/, (m) => ({ from: `${m[1]}0-01-01`, to: `${m[1]}9-12-31` })],
  [/\btoday\b/, (_, t) => ({ from: iso(t), to: iso(t) })],
  [
    /\byesterday\b/,
    (_, t) => {
      const y = iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1));
      return { from: y, to: y };
    },
  ],
];

export function parseDateQuery(text: string, today = new Date()): DateQuery {
  const s = text.toLowerCase();
  for (const [re, read] of PATTERNS) {
    const m = s.match(re);
    const span = m && read(m, today);
    if (m && span) return { ...span, rest: `${s.slice(0, m.index)} ${s.slice(m.index! + m[0].length)}`.trim(), years: [] };
  }
  const years = [...s.matchAll(new RegExp(`(?<![\\p{L}\\d])${YEAR}(?![\\p{L}\\d])`, "gu"))].map((m) => m[1]);
  return { rest: years.reduce((r, y) => r.replace(y, " "), s).trim(), years };
}
