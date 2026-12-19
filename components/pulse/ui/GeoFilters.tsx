"use client";

import { useId, useMemo, useState } from "react";
import type { Geography } from "@/lib/pulse/geo";

const field =
  "wp-touch h-8 rounded-full border border-white/15 bg-black px-3 text-[12.5px] text-wp-fg focus:border-wp-fg/50 focus:outline-none";
const plural = (n?: number) => (n === undefined ? "" : n ? `${n} ${n === 1 ? "story" : "stories"}` : "no stories yet");

export interface GeoValue {
  region?: string;
  country?: string;
  place?: string;
}

/**
 * Region (continent or UN M49 subregion), a searchable country box (any of ~250 countries and areas,
 * by name, alias or ISO code) and, when the country has known places, a state/city select. Counts
 * say how many stories each choice has, so an empty choice is never a surprise.
 */
export function GeoFilters({
  geo,
  counts,
  value,
  onChange,
}: {
  geo: Geography;
  /** Stories in the whole archive; left out while they load. */
  counts?: { country: Map<string, number>; region: Map<string, number>; place: Map<string, number> };
  value: GeoValue;
  onChange: (next: Required<GeoValue>) => void;
}) {
  const listId = useId();
  const region = value.region ?? "";
  const country = value.country ?? "";
  const countries = region ? geo.countriesIn(region) : geo.countries;
  const places = country ? placeOrder(geo, country) : [];
  const shown = country ? geo.countryName(country) : "";
  const [text, setText] = useState(shown);
  const [last, setLast] = useState(shown);
  if (shown !== last) {
    setLast(shown);
    setText(shown);
  }
  const options = useMemo(
    () => countries.map((c) => ({ code: c.code, name: c.name, n: counts && (counts.country.get(c.code) ?? 0) })),
    [countries, counts],
  );

  const pickCountry = (raw: string) => {
    const code = raw.trim() ? geo.resolveCountry(raw) : "";
    if (code === undefined) return; // still typing, or not a country: leave the filter as it is
    if (code !== country) onChange({ region, country: code, place: "" });
  };

  return (
    <>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-wp-muted">
        <span className="sr-only">Region</span>
        <select value={region} onChange={(e) => onChange({ region: e.target.value, country: "", place: "" })} className={`${field} max-w-[14rem]`}>
          <option value="">All regions</option>
          {geo.continents.map((c) => (
            <optgroup key={c.id} label={c.name}>
              <option value={c.id}>
                All of {c.name}
                {counts && ` (${counts.region.get(c.id) ?? 0})`}
              </option>
              {geo.subregions(c.id).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {counts && ` (${counts.region.get(s.id) ?? 0})`}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <label className="inline-flex items-center gap-2 text-[12.5px] text-wp-muted">
        <span className="sr-only">Country (type to search)</span>
        <input
          type="search"
          list={listId}
          value={text}
          placeholder={region ? `Country in ${geo.region(region)?.name ?? region}` : "Any country"}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            // Picking from the list (or typing an exact name or code) applies at once; clearing removes the filter.
            if (!e.target.value) onChange({ region, country: "", place: "" });
            else pickCountry(e.target.value);
          }}
          onBlur={() => {
            if (text && geo.resolveCountry(text) === undefined) setText(shown);
          }}
          className={`${field} w-[12.5rem] placeholder:text-wp-muted`}
        />
        <datalist id={listId}>
          {options.map((o) => (
            <option key={o.code} value={o.name} label={plural(o.n)} />
          ))}
        </datalist>
      </label>

      {places.length > 0 && (
        <label className="inline-flex items-center gap-2 text-[12.5px] text-wp-muted">
          <span className="sr-only">State or city</span>
          <select value={value.place ?? ""} onChange={(e) => onChange({ region, country, place: e.target.value })} className={`${field} max-w-[14rem]`}>
            <option value="">All of {geo.countryName(country)}</option>
            {places.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.parent ? "  " : ""}
                {pl.name}
                {pl.kind === "state" && pl.label ? ` (${pl.label.toLowerCase()})` : ""}
                {counts && ` · ${counts.place.get(pl.id) ?? 0}`}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

/** "Places" ordered so each state is followed by the places inside it. */
export function placeOrder(geo: Geography, country: string) {
  const all = geo.placesIn(country);
  const out = all.filter((p) => !p.parent);
  for (const p of all.filter((x) => x.parent)) {
    const at = out.findIndex((x) => x.id === p.parent);
    if (at < 0) out.push(p);
    else {
      let i = at + 1;
      while (i < out.length && out[i].parent === p.parent) i++;
      out.splice(i, 0, p);
    }
  }
  return out;
}
