"use client";

import { placeNamed } from "@/lib/pulse/data/places";
import { globeSearch } from "@/lib/pulse/globe/searchLink";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { findInArchive } from "@/lib/pulse/archive";
import { pulseActions, usePulseState } from "@/lib/pulse/store";
import type { SearchSuggestion } from "@/lib/pulse/types";
import { usePulse, type View } from "../PulseProvider";
import { Icon } from "../ui/Icon";

const QUICK = ["Climate", "Artificial intelligence", "India", "Elections", "Moon", "Earthquakes"];
const KIND_LABEL: Record<SearchSuggestion["kind"], string> = {
  story: "Story",
  country: "Country",
  region: "Region",
  place: "Place",
  organisation: "Organisation",
  category: "Category",
  topic: "Topic",
  event: "Event",
};

/** The global search: suggestions as you type, recent and quick searches when empty. */
export function GlobalSearch({ size = "hero", autoFocus = false, onDone }: { size?: "hero" | "bar"; autoFocus?: boolean; onDone?: () => void }) {
  const { service, navigate, openStory } = usePulse();
  const { recentSearches } = usePulseState();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  // Older stories are suggested by the API, a moment after the reader stops typing.
  const typed = text.trim();
  const [older, setOlder] = useState<{ text: string; items: SearchSuggestion[] }>({ text: "", items: [] });
  useEffect(() => {
    if (typed.length < 3) return;
    let live = true;
    const id = window.setTimeout(() => {
      findInArchive({ text: typed, prefix: true }, 4).then(
        (r) => live && setOlder({ text: typed, items: r.match === "exact" ? r.items.map((s) => ({ kind: "story", label: s.headline, target: { view: "story", params: { id: s.id } } })) : [] }),
        () => {}, // suggestions are optional; submitting the search reports a failure
      );
    }, 220);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [typed]);
  const items = useMemo<SearchSuggestion[]>(() => {
    if (typed.length >= 2) {
      const stored = older.text === typed ? older.items : [];
      const near = service.suggest(typed, 8).filter((s) => !stored.some((o) => o.target.params?.id === s.target.params?.id && s.kind === "story"));
      return [...near.slice(0, 8 - Math.min(stored.length, 4)), ...stored].slice(0, 8);
    }
    const recent = recentSearches.map<SearchSuggestion>((r) => ({ kind: "topic", label: r, target: { view: "explore", params: { q: r } } }));
    const quick = QUICK.filter((q) => !recentSearches.includes(q)).map<SearchSuggestion>((q) => ({ kind: "topic", label: q, target: { view: "explore", params: { q } } }));
    return [...recent, ...quick].slice(0, 8);
  }, [typed, older, service, recentSearches]);
  const recentCount = typed.length >= 2 ? 0 : Math.min(recentSearches.length, 8);

  const go = (s: SearchSuggestion) => {
    setOpen(false);
    if (s.kind !== "story") pulseActions.rememberSearch(s.label);
    // Picked suggestions play out on the globe too: places land there, anything else makes way for the news;
    // events open their Intelligence page.
    const p = s.target.params ?? {};
    const onGlobe =
      s.target.view === "story"
        ? globeSearch.run({ storyId: p.id, q: text.trim() })
        : s.target.view === "explore"
          ? globeSearch.run(
              p.place && placeNamed(s.label.split(" · ")[0])
                ? { q: s.label.split(" · ")[0] }
                : p.region
                  ? { q: s.label, region: p.region }
                  : { country: p.country, category: p.category, subcategory: p.subcategory, organisation: p.organisation, q: p.q ?? s.label },
            )
          : false;
    if (onGlobe) setText(size === "hero" ? s.label : "");
    else {
      setText("");
      if (s.target.view === "story") openStory(p.id);
      else navigate(s.target.view as View, s.target.view === "explore" ? { ...p, scope: "all" } : p);
    }
    onDone?.();
  };
  const submit = () => {
    const q = text.trim();
    if (active >= 0 && items[active]) return go(items[active]);
    if (!q) return;
    pulseActions.rememberSearch(q);
    setOpen(false);
    // With the 3D globe on screen, the search plays out on Earth (spin, then the story pops out of
    // its country); otherwise, or with no place to pin, the results list opens as before.
    if (globeSearch.run({ q })) {
      if (size !== "hero") setText("");
    } else {
      setText("");
      navigate("explore", { q });
    }
    onDone?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };

  const hero = size === "hero";
  return (
    <form
      role="search"
      className="relative w-full"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search World Pulse
      </label>
      <Icon name="search" className={`pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 text-wp-muted ${hero ? "left-4.5 size-5 sm:left-5" : "left-3.5 size-4"}`} />
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={text}
        placeholder="Search any news, old or new: a headline, topic, place or date"
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKey}
        className={`w-full rounded-full border border-wp-line bg-[rgb(12_12_12/0.55)] text-wp-fg shadow-[inset_0_1px_0_rgb(245_242_233/0.08),0_18px_40px_-18px_rgb(0_0_0/0.9)] backdrop-blur-xl transition-colors placeholder:text-wp-muted hover:border-[rgb(245_242_233/0.26)] focus:border-wp-fg/50 focus:outline-none ${
          hero ? "h-14 pr-14 pl-12 text-[15px] sm:pr-28 sm:pl-13" : "h-10 pr-3 pl-10 text-[13.5px]"
        }`}
      />
      {hero && (
        <button type="submit" aria-label="Search" className="absolute top-1.5 right-1.5 bottom-1.5 grid place-items-center rounded-full bg-wp-fg px-3.5 text-[13.5px] font-semibold text-black hover:bg-white sm:px-5">
          <Icon name="search" className="size-[18px] sm:hidden" />
          <span className="hidden sm:inline">Search</span>
        </button>
      )}

      {open && items.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Search suggestions"
          className="wp-glass-menu absolute top-full right-0 left-0 z-40 mt-2 max-h-[min(60vh,26rem)] overflow-auto rounded-[20px] p-1.5 text-left"
        >
          {text.trim().length < 2 && (
            <li role="presentation" className="flex items-center justify-between px-3 pt-1.5 pb-1 font-label text-[12px] tracking-[0.2em] text-wp-muted uppercase">
              <span>{recentCount ? "Recent searches" : "Try"}</span>
              {recentCount > 0 && (
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pulseActions.clearSearches()} className="tracking-normal normal-case hover:text-wp-fg">
                  Clear
                </button>
              )}
            </li>
          )}
          {items.map((s, i) => (
            <li
              key={`${s.kind}-${s.target.params?.id ?? s.label}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(s)}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-wp-fg/85 aria-selected:bg-white/[0.08] hover:bg-white/[0.06]"
            >
              <Icon name={i < recentCount ? "clock" : s.kind === "story" ? "layers" : s.kind === "country" ? "globe" : s.kind === "event" ? "spark" : "search"} className="size-4 shrink-0 text-wp-muted" />
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              {text.trim().length >= 2 && <span className="font-label text-[12px] tracking-[0.14em] text-wp-muted uppercase">{KIND_LABEL[s.kind]}</span>}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
