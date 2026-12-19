import { timeZone } from "./api";
import { parseDateQuery } from "./dateQuery";

/** A historical search as the reader asked it. `text` may hold a date ("tsunami december 2004"). */
export interface ArchiveQuery {
  text?: string;
  category?: string;
  subcategory?: string;
  region?: string;
  country?: string;
  place?: string;
  organisation?: string;
  event?: string;
  /** Inclusive ISO days. */
  from?: string;
  to?: string;
  /** Which date the days mean: when it was published, when it happened, or either. */
  dateField?: "any" | "published" | "event";
  sort?: "relevance" | "newest" | "oldest" | "significance";
  /** Still typing: the last word may be unfinished. */
  prefix?: boolean;
}

/** The parameters of GET /news/search, always in the same order (they also name the remembered results). */
export function archiveParams(q: ArchiveQuery, today = new Date(), tz = timeZone()): string {
  const out = new URLSearchParams();
  const put = (k: string, v?: string) => v && out.append(k, v);
  let { from, to } = q;
  if (q.text?.trim()) {
    const when = parseDateQuery(q.text, today);
    put("q", when.rest.replace(/\s+/g, " ").trim());
    // A typed date inside picked days: both apply.
    if (when.from) from = from && from > when.from ? from : when.from;
    if (when.to) to = to && to < when.to ? to : when.to;
    put("monthDay", when.monthDay?.slice(1));
    for (const y of [...new Set(when.years)].slice(0, 4)) put("year", y);
  }
  put("from", from);
  put("to", to);
  if (q.dateField !== "any") put("dateField", q.dateField);
  for (const k of ["category", "subcategory", "region", "country", "place", "organisation", "event", "sort"] as const) put(k, q[k]);
  if (q.prefix) put("prefix", "true");
  put("tz", tz);
  return out.toString();
}
