"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { findInArchive, getRelated, getStory } from "@/lib/pulse/archive";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { countryName } from "@/lib/pulse/data/geography";
import { meaningsOf, type Meaning } from "@/lib/pulse/ambiguous";
import { correct } from "@/lib/pulse/text";
import { globeSearch, type GlobePlace, type SeekPhase } from "@/lib/pulse/globe/searchLink";
import { resolveSearch, type ArchiveReader, type GlobeHit, type GlobeSearchRequest } from "@/lib/pulse/globe/searchResults";
import type { Story } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { Icon } from "../ui/Icon";
import { imageFor, OriginalLink, SaveButton, StoryCard, StoryImage, StoryMeta, TextButton } from "../ui/primitives";

interface Spot {
  /** What was searched, as shown on the card. */
  q: string;
  /** Where "All results" goes. */
  explore: Record<string, string>;
  /** The hit on the card, and the other countries' hits (small pins). */
  current: GlobeHit | null;
  hits: GlobeHit[];
  /** Every match with a pin (several stories can share one place). */
  all: GlobeHit[];
  /** Stories matching the search in all (including those with no place on the map). */
  total: number;
  /** Not about a place: the news to pop up once Earth has vanished, and whether it matched exactly. */
  news: Story[];
  related: Story[];
  exact: boolean;
  /**
   * choose: the name has several meanings, the reader picks one; asking: the archive is being searched; shown: a story on its pin; list: the news without the
   * globe; none: nothing found; failed: the archive couldn't be reached.
   */
  status: "choose" | "asking" | "spinning" | "shown" | "list" | "none" | "failed";
  /** What was asked, to try again. */
  req: GlobeSearchRequest;
  /** choose: what the name can mean. */
  meanings?: Meaning[];
  /** The search with its typing mistakes corrected, when that finds stories. */
  better?: string;
}
const archive: ArchiveReader = { find: findInArchive, story: getStory };
const NEWS_SHOWN = 6;

const place = (h: GlobeHit): GlobePlace => ({ key: h.key, lat: h.lat, lon: h.lon });
/** "Cannes, France" when the pin is on a place, else the country. */
const where = (h: GlobeHit) => (h.place ? `${h.place}, ${countryName(h.code)}` : countryName(h.code));
const CARD_W = 300;
const GAP = 34;

/**
 * Search on the globe: Earth spins up while it "looks", slows down and stops with the best match's
 * country facing you, and the story pops out of a pin there. Other matching countries get small
 * pins you can pick. A search that isn't about a place (a topic, a headline, a date) has nowhere to
 * land: Earth spins, vanishes, and the matching news pops up in its place. Registered as the dashboard's search runner (see `globeSearch`).
 */
export function SearchSpotlight() {
  const { service, navigate, openStory, route } = usePulse();
  const reduced = useReducedMotion();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [mobile, setMobile] = useState(false);
  const spotRef = useRef(spot);
  const pinRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const otherRefs = useRef(new Map<string, HTMLButtonElement>());
  const titleRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    spotRef.current = spot;
  });

  // Each search (and closing) makes the answers of earlier ones outdated.
  const turn = useRef(0);
  const close = useCallback(() => {
    turn.current += 1;
    if (!spotRef.current) return;
    globeSearch.release();
    setSpot(null);
  }, []);

  // The search runner: search the stored archive, pick what to pin, then ask the globe to spin and land on it.
  const run = useCallback(
    async (req: GlobeSearchRequest) => {
      const mine = ++turn.current;
      const meanings = Object.keys(req).every((k) => k === "q") ? meaningsOf(req.q ?? "") : [];
      const asking: Spot = { q: req.q ?? "", explore: {}, current: null, hits: [], all: [], total: 0, news: [], related: [], exact: true, status: "asking", req };
      setSpot(meanings.length ? { ...asking, status: "choose", meanings } : asking);
      if (route.view !== "home") navigate("home");
      if (meanings.length) {
        globeSearch.release();
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
        return;
      }
      // From further down the page, go back up to the globe first.
      const atTop = new Promise<void>((done) => {
        if (window.scrollY <= 4) return done();
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
        const t0 = performance.now();
        const wait = () => (window.scrollY <= 4 || performance.now() - t0 > 1200 ? done() : requestAnimationFrame(wait));
        requestAnimationFrame(wait);
      });
      try {
        const r = await resolveSearch(archive, req, service.geo.countries, (c) => service.taxonomy.name(c), [...service.geo.continents, ...service.geo.subregions()]);
        const listed = r.mode === "news" && r.total > 0;
        const top = listed ? null : r.top;
        const news = listed ? r.results.slice(0, NEWS_SHOWN) : [];
        // Extra reading beside few matches; the matches still show if it can't be loaded.
        const related = news.length && news.length < 3 ? (await getRelated(news[0].id).catch(() => [])).filter((s) => !news.some((n) => n.id === s.id)).slice(0, 3) : [];
        const better = r.corrections && Object.keys(r.corrections).length ? correct(req.q ?? "", r.corrections) : undefined;
        await atTop;
        if (turn.current !== mine) return;
        if (r.total === 0) {
          // Nothing to fly to: say so at once, without turning Earth.
          globeSearch.release();
          setSpot({ ...asking, q: r.label, explore: r.explore, status: "none", better });
          return;
        }
        globeSearch.seek(top && place(top), top ? r.others.map(place) : [], reduced, listed);
        setSpot({ q: r.label, explore: r.explore, current: top, hits: top ? [top, ...r.others] : [], all: r.all, total: r.total, news, related, exact: r.exact, status: "spinning", req, better });
      } catch {
        if (turn.current !== mine) return;
        globeSearch.release();
        setSpot({ ...asking, status: "failed" });
      }
    },
    [service, navigate, route.view, reduced],
  );

  useEffect(() => {
    globeSearch.setRunner((r) => void run(r));
    return () => globeSearch.setRunner(null);
  }, [run]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // Follow the globe every frame: phase changes, and where the pins are on screen.
  useEffect(() => {
    let phase: SeekPhase = globeSearch.current().phase;
    return globeSearch.subscribe((f) => {
      const s = spotRef.current;
      if (f.phase !== phase) {
        const was = phase;
        phase = f.phase;
        if (s?.status === "spinning" && f.phase === "landed") setSpot({ ...s, status: "shown" });
        if (s?.status === "spinning" && f.phase === "gone") setSpot({ ...s, status: "list" });
        if (s?.status === "spinning" && f.phase === "idle" && was === "land") setSpot({ ...s, status: "none" });
      }
      if (!s?.current) return;
      const byKey = new Map(f.pins.map((p) => [p.key, p]));
      const main = byKey.get(s.current.key);
      const pin = pinRef.current;
      if (pin && main) {
        pin.style.translate = `${main.x}px ${main.y}px`;
        pin.style.opacity = String(Math.max(0, Math.min(1, (main.facing - 0.05) * 6)));
      }
      for (const [key, el] of otherRefs.current) {
        const p = byKey.get(key);
        if (!p) continue;
        el.style.translate = `${p.x}px ${p.y}px`;
        const vis = p.facing > 0.12;
        el.style.opacity = vis ? String(Math.min(1, (p.facing - 0.12) * 5)) : "0";
        el.style.pointerEvents = vis ? "auto" : "none";
      }
      const card = cardRef.current;
      if (card && main && !mobile) {
        // Card beside the pin: to the right and above when there is room, otherwise flipped/clamped.
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const h = card.offsetHeight;
        const right = main.x + GAP + CARD_W < vw - 12;
        const x = right ? main.x + GAP : Math.max(12, main.x - GAP - CARD_W);
        // Keep clear of the header and the hero's search box.
        const box = document.querySelector("[data-hero-search]")?.getBoundingClientRect();
        const minTop = Math.max(84, box && box.bottom > 0 ? box.bottom + 16 : 84);
        const y = Math.min(vh - h - 12, Math.max(minTop, main.y - h * 0.5));
        card.style.left = `${x}px`;
        card.style.top = `${y}px`;
        card.style.transformOrigin = right ? "0% 60%" : "100% 60%";
        // The pin's name sits on the side away from the card.
        const label = labelRef.current;
        if (label) {
          label.style.left = right ? "auto" : "16px";
          label.style.right = right ? "16px" : "auto";
        }
        card.style.opacity = main.facing > 0.05 ? "1" : "0";
        const line = lineRef.current;
        if (line) {
          line.setAttribute("x1", String(main.x));
          line.setAttribute("y1", String(main.y));
          line.setAttribute("x2", String(right ? x : x + CARD_W));
          line.setAttribute("y2", String(Math.min(y + h - 24, Math.max(y + 24, main.y))));
          line.style.opacity = main.facing > 0.05 ? "1" : "0";
        }
      }
    });
  }, [mobile]);

  // Close on Esc, on a click (not a drag) on empty globe, when scrolling into the sections, or leaving Home.
  useEffect(() => {
    if (!spot) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = (e.target as Element).closest?.("[data-globe]") ? { x: e.clientX, y: e.clientY } : null;
    };
    const onUp = (e: PointerEvent) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) close();
      down = null;
    };
    const onScroll = () => {
      // While a search is being looked up, the page is still scrolling back to the globe.
      if (window.scrollY > window.innerHeight * 0.5 && spotRef.current?.status !== "asking" && spotRef.current?.status !== "choose") close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("scroll", onScroll);
    };
  }, [spot, close]);

  useEffect(() => {
    if (route.view !== "home") close();
  }, [route.view, close]);

  // On phones the card is a bottom sheet; the globe's zoom buttons step aside while it is open
  // (and while there is no globe to zoom).
  const sheet = (mobile && spot?.status === "shown") || spot?.status === "list";
  useEffect(() => {
    if (!sheet) return;
    document.documentElement.dataset.searchSheet = "";
    return () => {
      delete document.documentElement.dataset.searchSheet;
    };
  }, [sheet]);

  // "No stories" notice goes away by itself.
  useEffect(() => {
    if (spot?.status !== "none") return;
    if (spot.better) return; // there is something to answer
    const id = window.setTimeout(close, 12_000);
    return () => window.clearTimeout(id);
  }, [spot?.status, spot?.better, close]);

  // When the card appears, move focus to it (unless the reader has gone elsewhere meanwhile).
  useEffect(() => {
    if (spot?.status !== "shown") return;
    const a = document.activeElement;
    if (!a || a === document.body || a.matches("input[type=search], h1")) titleRef.current?.focus({ preventScroll: true });
  }, [spot?.status, spot?.current?.story.id]);

  /** Another country's pin: turn Earth to it and show its story. */
  const pick = (h: GlobeHit) => {
    const s = spotRef.current;
    if (!s) return;
    turn.current += 1;
    globeSearch.seek(place(h), s.hits.filter((o) => o.key !== h.key).map(place), true);
    setSpot({ ...s, current: h, status: "spinning" });
  };

  const live =
    spot?.status === "choose"
      ? `Which ${spot.q} do you mean?`
      : spot?.status === "spinning" || spot?.status === "asking"
      ? `Searching the world for ${spot.q}`
      : spot?.status === "shown" && spot.current
        ? `${spot.current.story.headline}, in ${where(spot.current)}. ${spot.total} ${spot.total === 1 ? "story matches" : "stories match"}.`
        : spot?.status === "list"
          ? `${listTitle(spot)}.`
          : spot?.status === "none"
            ? `No stories found for ${spot.q}${spot.better ? `. Did you mean ${spot.better}?` : ""}`
            : spot?.status === "failed"
              ? "The search couldn't be completed"
              : "";

  const story = spot?.current?.story;
  const shown = spot?.status === "shown" && story;
  // Other stories at the same pin: step through them on the card, without turning Earth.
  const here = spot?.current ? spot.all.filter((h) => h.key === spot.current!.key) : [];
  const at = here.findIndex((h) => h.story.id === story?.id);
  const step = (d: 1 | -1) => {
    if (!spot || here.length < 2) return;
    const next = here[(at + d + here.length) % here.length];
    setSpot({ ...spot, current: next, hits: spot.hits.map((h) => (h.key === next.key ? next : h)) });
  };

  return (
    <div data-keep-focus className="pointer-events-none fixed inset-0 z-20" aria-hidden={!spot}>
      <p role="status" aria-live="polite" className="sr-only">
        {live}
      </p>
      {(spot?.status === "asking" || (spot?.status === "spinning" && !reduced)) && (
        <p className="wp-fade-in absolute inset-x-0 bottom-[18%] text-center font-label text-[12px] tracking-[0.34em] text-wp-fg/70 uppercase">Searching the world…</p>
      )}
      {spot?.status === "choose" && <WhichOne q={spot.q} meanings={spot.meanings ?? []} onPick={(m) => globeSearch.run(m.search)} onClose={close} />}

      {(spot?.status === "none" || spot?.status === "failed") && (
        <div className="wp-glass-menu wp-fade-in pointer-events-auto absolute bottom-[16%] left-1/2 flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center gap-3 rounded-[22px] py-2 pr-2 pl-5 text-[13.5px]">
          {spot.status === "failed" ? (
            <span>The search couldn&apos;t be completed. The news service can&apos;t be reached.</span>
          ) : (
            <span>
              No stored story matches <q>{spot.q}</q>
              {spot.better && (
                <>
                  . Did you mean{" "}
                  <button type="button" onClick={() => globeSearch.run({ q: spot.better })} className="font-semibold underline underline-offset-4 hover:decoration-2">
                    {spot.better}
                  </button>
                  ?
                </>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (spot.status === "failed") return void run(spot.req);
              close();
              navigate("explore", { ...spot.explore, scope: "all" });
            }}
            className="wp-touch shrink-0 rounded-full bg-wp-fg px-3.5 py-1.5 text-[12.5px] font-semibold text-black hover:bg-white"
          >
            {spot.status === "failed" ? "Try again" : "More options"}
          </button>
          <button type="button" onClick={close} aria-label="Dismiss" className="wp-touch grid size-7 place-items-center rounded-full text-wp-fg/70 hover:bg-white/10 hover:text-wp-fg">
            <Icon name="close" className="size-3.5" />
          </button>
        </div>
      )}

      {spot?.status === "list" && (
        <NewsPopup
          spot={spot}
          onClose={close}
          onAll={() => {
            const to = spot.explore;
            close();
            navigate("explore", { ...to, scope: "all" });
          }}
        />
      )}

      {spot?.current && (
        <>
          {spot.status === "shown" && !mobile && (
            <svg className="absolute inset-0 size-full overflow-visible" aria-hidden>
              <line ref={lineRef} stroke="rgb(245 242 233 / 0.55)" strokeWidth="1.25" style={{ opacity: 0 }} />
            </svg>
          )}
          {/* Small pins: the other countries among the matches. */}
          {spot.status === "shown" &&
            spot.hits
              .filter((h) => h.key !== spot.current!.key)
              .map((h) => (
                <button
                  key={h.key}
                  ref={(el) => {
                    if (el) otherRefs.current.set(h.key, el);
                    else otherRefs.current.delete(h.key);
                  }}
                  type="button"
                  onClick={() => pick(h)}
                  title={`${where(h)}: ${h.story.headline}`}
                  aria-label={`Show the story from ${where(h)}: ${h.story.headline}`}
                  className="wp-fade-in group absolute top-0 left-0 -mt-3 -ml-3 grid size-6 place-items-center rounded-full"
                  style={{ opacity: 0 }}
                >
                  <span className="size-2.5 rounded-full border border-black/40 bg-wp-fg/80 shadow-[0_0_0_4px_rgb(245_242_233/0.14)] transition-transform group-hover:scale-125" />
                </button>
              ))}
          <div ref={pinRef} className="absolute top-0 left-0" style={{ opacity: 0 }} aria-hidden>
            {spot.status === "shown" && (
              <>
                <span className="wp-ping absolute -top-7 -left-7 size-14 rounded-full border border-wp-fg/50" />
                <span className="wp-ping absolute -top-7 -left-7 size-14 rounded-full border border-wp-fg/40 [animation-delay:1.1s]" />
                <span className="absolute -top-4 -left-4 size-8 rounded-full border border-wp-fg/55" />
                <span className="absolute -top-[5px] -left-[5px] size-2.5 rounded-full bg-wp-fg shadow-[0_0_14px_rgb(245_242_233/0.8)]" />
                <span ref={labelRef} className="wp-glass-chip wp-fade-in absolute -top-[11px] left-4 rounded-full px-2.5 py-0.5 font-label text-[12px] tracking-[0.14em] whitespace-nowrap text-wp-fg/90 uppercase">
                  {spot.current.place ?? countryName(spot.current.code)}
                </span>
              </>
            )}
          </div>

          {shown && (
            <div
              ref={cardRef}
              role="region"
              aria-label={`Search result for ${spot.q}`}
              key={story.id}
              className={`wp-glass-menu wp-pop pointer-events-auto absolute overflow-hidden ${
                mobile ? "inset-x-2 bottom-2 rounded-[22px]" : "rounded-[20px]"
              }`}
              style={mobile ? undefined : { width: CARD_W, opacity: 0 }}
            >
              <div className={mobile ? "flex gap-3 p-3" : ""}>
                {imageFor(story) && (
                  <button type="button" onClick={() => openStory(story.id)} tabIndex={-1} aria-hidden className={mobile ? "shrink-0" : "block w-full"}>
                    <StoryImage story={story} sizes={mobile ? "112px" : "300px"} className={mobile ? "aspect-square w-24 rounded-xl" : "aspect-[2/1] rounded-t-[19px]"} />
                  </button>
                )}
                <div className={mobile ? "min-w-0 flex-1" : "p-4 pb-3"}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="font-label text-[12px] tracking-[0.2em] text-wp-muted uppercase">
                      {spot.total} {spot.total === 1 ? "story matches" : "stories match"} “{spot.q}”
                    </p>
                    {here.length > 1 && (
                      <div className="flex shrink-0 items-center gap-0.5 text-wp-fg/75" aria-label={`Stories at ${spot.current!.place ?? countryName(spot.current!.code)}`} role="group">
                        <button type="button" onClick={() => step(-1)} aria-label="Previous story here" className="wp-touch grid size-6 place-items-center rounded-full hover:bg-white/[0.08] hover:text-wp-fg">
                          <Icon name="arrow" className="size-3 rotate-180" />
                        </button>
                        <span className="font-label text-[12px] tabular-nums">
                          {at + 1}/{here.length}
                        </span>
                        <button type="button" onClick={() => step(1)} aria-label="Next story here" className="wp-touch grid size-6 place-items-center rounded-full hover:bg-white/[0.08] hover:text-wp-fg">
                          <Icon name="arrow" className="size-3" />
                        </button>
                      </div>
                    )}
                  </div>
                  <StoryMeta story={story} compact />
                  <h2 className="mt-1.5">
                    <button
                      ref={titleRef}
                      type="button"
                      onClick={() => openStory(story.id)}
                      className="text-left text-[15.5px] leading-snug font-semibold hover:underline hover:decoration-white/30 hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wp-fg/50"
                    >
                      {story.headline}
                    </button>
                  </h2>
                  {!mobile && <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-wp-fg/65">{story.summary}</p>}
                  <p className="mt-1.5 flex">
                    <OriginalLink story={story} />
                  </p>
                </div>
              </div>
              <div className={`flex items-center justify-between gap-2 border-t border-wp-line ${mobile ? "px-3 py-2" : "px-4 py-2.5"}`}>
                <TextButton onClick={() => openStory(story.id)}>Read more</TextButton>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const to = spot.explore;
                      close();
                      navigate("explore", { ...to, scope: "all" });
                    }}
                    className="wp-touch rounded-full px-2.5 py-1 text-[12px] text-wp-fg/70 hover:bg-white/[0.07] hover:text-wp-fg"
                  >
                    All results
                  </button>
                  <SaveButton id={story.id} />
                  <button type="button" onClick={close} aria-label="Close search result" className="wp-touch grid size-8 place-items-center rounded-full text-wp-fg/70 hover:bg-white/[0.07] hover:text-wp-fg">
                    <Icon name="close" className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const listTitle = (s: Spot) =>
  s.exact ? `${s.total} ${s.total === 1 ? "story matches" : "stories match"} “${s.q}”` : `Nothing matches “${s.q}” exactly. The closest stories`;

/** Asks which of several places with the same name is meant. */
function WhichOne({ q, meanings, onPick, onClose }: { q: string; meanings: Meaning[]; onPick: (m: Meaning) => void; onClose: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), [q]);
  return (
    <div role="group" aria-label={`Which ${q} do you mean?`} className="wp-glass-menu wp-fade-in pointer-events-auto absolute bottom-[14%] left-1/2 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 rounded-[22px] p-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[14px] font-semibold">
          Which <q>{q}</q> do you mean?
        </p>
        <button type="button" onClick={onClose} aria-label="Close" className="wp-touch grid size-8 place-items-center rounded-full text-wp-fg/70 hover:bg-white/10 hover:text-wp-fg">
          <Icon name="close" className="size-3.5" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {meanings.map((m, i) => (
          <button
            key={m.label + m.hint}
            ref={i === 0 ? first : undefined}
            type="button"
            onClick={() => onPick(m)}
            className="rounded-2xl border border-wp-line bg-black/50 px-4 py-2.5 text-left hover:border-wp-fg/50 hover:bg-white/[0.07]"
          >
            <span className="block text-[14px] font-semibold">{m.label}</span>
            <span className="block text-[12px] text-wp-fg/70">{m.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The news, popping up where Earth was: matches first, then related stories when there are few. */
function NewsPopup({ spot, onClose, onAll }: { spot: Spot; onClose: () => void; onAll: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ top: number; maxHeight: number }>();
  // Under the search box, so the reader can search again; on short screens it may cover it.
  useLayoutEffect(() => {
    const measure = () => {
      const box = document.querySelector("[data-hero-search]")?.getBoundingClientRect();
      const top = Math.max(76, Math.min((box?.bottom ?? 76) + 16, window.innerHeight - 300));
      setFit({ top, maxHeight: window.innerHeight - top - 16 });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  useEffect(() => {
    const a = document.activeElement;
    if (!a || a === document.body || a.matches("input[type=search], h1")) ref.current?.focus({ preventScroll: true });
  }, []);
  const cards = (stories: Story[], from: number) => (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {stories.map((s, i) => (
        <li key={s.id} className="wp-pop wp-glass-inset min-w-0 rounded-2xl p-3" style={{ animationDelay: `${(from + i) * 70}ms` }}>
          <StoryCard story={s} variant="compact" headingLevel={3} />
        </li>
      ))}
    </ul>
  );
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={`Search results for ${spot.q}`}
      className="wp-glass-menu wp-fade-in pointer-events-auto absolute inset-x-2 mx-auto flex max-w-[1040px] flex-col overflow-hidden rounded-[22px] text-left outline-none sm:inset-x-6"
      style={fit}
    >
      <header className="flex items-center justify-between gap-3 border-b border-wp-line px-4 py-2.5 sm:px-5">
        <h2 className="min-w-0 text-[13.5px] font-semibold">
          {listTitle(spot)}
          {spot.better && (
            <span className="block font-normal text-wp-fg/75">
              Did you mean{" "}
              <button type="button" onClick={() => globeSearch.run({ q: spot.better })} className="font-semibold text-wp-fg underline underline-offset-4 hover:decoration-2">
                {spot.better}
              </button>
              ?
            </span>
          )}
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          {spot.total > spot.news.length && <TextButton onClick={onAll}>All results</TextButton>}
          <button type="button" onClick={onClose} aria-label="Close search results" className="wp-touch grid size-8 place-items-center rounded-full text-wp-fg/70 hover:bg-white/[0.07] hover:text-wp-fg">
            <Icon name="close" className="size-3.5" />
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
        {cards(spot.news, 0)}
        {spot.related.length > 0 && (
          <>
            <h3 className="mt-5 mb-3 font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">Related stories</h3>
            {cards(spot.related, spot.news.length)}
          </>
        )}
      </div>
    </section>
  );
}
