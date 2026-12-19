"use client";

import { useMemo, useState } from "react";
import { pulseActions, usePulseState } from "@/lib/pulse/store";
import type { Taxonomy } from "@/lib/pulse/taxonomy";
import { href, usePulse, useTaxonomy } from "../PulseProvider";
import { NoLatest, useCounts, useNothing, WindowBadge } from "../ui/archive";
import { Icon } from "../ui/Icon";
import { Chip, Panel, StoryCard, TextButton } from "../ui/primitives";
import { ViewShell } from "./ExploreView";

/**
 * The saved follow that means this category: the slug itself, or an older slug (alias) saved before
 * the taxonomy changed. Saved follows are never rewritten; they are matched through the aliases.
 */
export function followedCategory(saved: string[], slug: string, tax: Taxonomy): string | undefined {
  return saved.find((f) => f === slug || tax.resolve(f) === slug);
}

export function FollowButton({ kind, value, label }: { kind: "countries" | "categories" | "topics"; value: string; label: string }) {
  const { follows } = usePulseState();
  const tax = useTaxonomy();
  const stored = kind === "categories" ? followedCategory(follows.categories, value, tax) : follows[kind].includes(value) ? value : undefined;
  const on = stored !== undefined;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => pulseActions.toggleFollow(kind, stored ?? value)}
      className="wp-touch inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-[13px] font-semibold transition-colors hover:border-white/40 aria-pressed:border-wp-fg aria-pressed:bg-wp-fg aria-pressed:text-black"
    >
      <Icon name={on ? "check" : "plus"} className="size-3.5" />
      {on ? `Following ${label}` : `Follow ${label}`}
    </button>
  );
}

/** Categories: search the list (subcategories too), open one to see its stories, follow it, jump to related ones. */
export function CategoriesView() {
  const nothing = useNothing();
  const { service, route, setParams, navigate } = usePulse();
  const tax = service.taxonomy;
  const [filter, setFilter] = useState("");
  const { follows } = usePulseState();
  // ?c= is a top-level category (old slugs still work); ?s= narrows to one of its subcategories.
  const selected = route.params.c ? tax.get(tax.rootOf(route.params.c) ?? route.params.c) : undefined;
  const sub = route.params.s ? tax.get(route.params.s) : undefined;
  // The latest news per category; older stories are found by searching.
  const counts = useMemo(() => service.categoryCounts(), [service]);
  const allCounts = useCounts()?.category;
  const f = filter.trim().toLowerCase();
  const subMatches = (slug: string) => (f ? tax.children(slug).filter((c) => c.name.toLowerCase().includes(f)) : []);
  const shown = tax.top.filter((c) => (c.name + " " + c.description).toLowerCase().includes(f) || subMatches(c.slug).length > 0);

  if (selected) {
    const sort = route.params.sort === "significance" ? "significance" : "newest";
    const stories = service.query({ category: selected.slug, subcategory: sub?.slug, sort });
    const older = allCounts && (allCounts.get(sub?.slug ?? selected.slug) ?? 0) - stories.length;
    const children = tax.children(selected.slug);
    const base = (extra: Record<string, string> = {}) => ({ c: selected.slug, ...(sub ? { s: sub.slug } : {}), ...(sort === "significance" ? { sort } : {}), ...extra });
    return (
      <ViewShell eyebrow="Category" title={selected.name} intro={selected.description} badge={<WindowBadge />}>
        <Panel as="div" className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <FollowButton kind="categories" value={selected.slug} label={selected.short} />
            <Chip active={sort === "newest"} onClick={() => setParams(base({ sort: "" }))}>
              Newest
            </Chip>
            <Chip active={sort === "significance"} onClick={() => setParams(base({ sort: "significance" }))}>
              Most significant
            </Chip>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-wp-muted">
            Related:
            {selected.related.map((r) => (
              <a key={r} href={href("categories", { c: r })} className="wp-touch inline-flex items-center rounded-full border border-white/12 px-3 py-1 text-wp-fg/80 hover:border-white/30 hover:text-wp-fg">
                {tax.name(r)}
              </a>
            ))}
          </div>
        </Panel>
        {children.length > 0 && (
          <Panel as="section" aria-label={`${selected.short} subcategories`} className="p-4 sm:p-6">
            <p className="mb-3 font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">Subcategories</p>
            <div className="flex flex-wrap gap-1.5">
              <Chip active={!sub} onClick={() => setParams(base({ s: "" }))}>
                All
              </Chip>
              {children.map((c) => {
                const n = counts.get(c.slug) ?? 0;
                return (
                  <Chip key={c.slug} active={sub?.slug === c.slug} onClick={() => setParams(base({ s: c.slug }))} title={`${n} latest ${n === 1 ? "story" : "stories"}`}>
                    <span className={n ? "" : "opacity-75"}>{c.name}</span>
                    <span className="ml-1.5 text-[12px] text-wp-muted tabular-nums">{n}</span>
                  </Chip>
                );
              })}
            </div>
          </Panel>
        )}
        <Panel as="div" className="p-4 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <p className="text-[13px] text-wp-muted">
              {stories.length} latest {stories.length === 1 ? "story" : "stories"}
              {sub ? ` in ${sub.name}` : ""}
            </p>
            <TextButton onClick={() => navigate("categories")}>All categories</TextButton>
          </div>
          {stories.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {stories.map((s) => (
                <StoryCard key={s.id} story={s} variant="feature" headingLevel={2} />
              ))}
            </div>
          ) : (
            <NoLatest what={`Nothing in ${sub?.name ?? selected.name}`}>
              {older === 0 ? (
                <p className="max-w-xl text-[13px] text-wp-muted">The archive has no story for this category yet either. Nothing is made up to fill it.</p>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate("explore", { category: selected.slug, subcategory: sub?.slug ?? "", scope: "all" })}
                  className="rounded-full bg-wp-fg px-5 py-2 text-[13px] font-semibold text-black hover:bg-white"
                >
                  Search older news{older ? ` (${older})` : ""}
                </button>
              )}
            </NoLatest>
          )}
        </Panel>
      </ViewShell>
    );
  }

  return (
    <ViewShell eyebrow="Categories" title="Every subject" intro={`${tax.top.length} categories and ${tax.all.length - tax.top.length} subcategories, from elections to esports. Follow the ones you care about to shape the “For you” list in My Pulse.`} badge={<WindowBadge />}>
      <Panel as="div" className="p-4 sm:p-6">
        <div className="relative max-w-md">
          <label htmlFor="cat-filter" className="sr-only">
            Search categories
          </label>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-wp-muted" />
          <input
            id="cat-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search categories and subcategories"
            className="wp-touch h-10 w-full rounded-full border border-white/15 bg-black/70 pr-3 pl-10 text-[14px] placeholder:text-wp-muted focus:border-wp-fg/50 focus:outline-none"
          />
        </div>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((c) => {
            const stored = followedCategory(follows.categories, c.slug, tax);
            const following = stored !== undefined;
            const matched = subMatches(c.slug);
            return (
              <li key={c.slug} className="wp-glass-inset flex flex-col rounded-2xl p-4">
                <a href={href("categories", { c: c.slug })} className="group">
                  <h2 className="text-[15.5px] font-semibold group-hover:underline group-hover:underline-offset-4">{c.name}</h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-wp-muted">{c.description}</p>
                </a>
                {matched.length > 0 && (
                  <p className="mt-2 flex flex-wrap gap-1">
                    {matched.map((m) => (
                      <a key={m.slug} href={href("categories", { c: c.slug, s: m.slug })} className="wp-touch inline-flex items-center rounded-full bg-white/[0.08] px-2 py-0.5 text-[12px] text-wp-fg/85 hover:bg-white/[0.14]">
                        {m.name}
                      </a>
                    ))}
                  </p>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <span className="text-[12px] text-wp-muted tabular-nums">{counts.get(c.slug) ? `${counts.get(c.slug)} latest` : !allCounts || allCounts.get(c.slug) ? nothing("No latest news") : "No stories yet"}</span>
                  <button
                    type="button"
                    aria-pressed={following}
                    aria-label={following ? `Unfollow ${c.name}` : `Follow ${c.name}`}
                    onClick={() => pulseActions.toggleFollow("categories", stored ?? c.slug)}
                    className="wp-touch inline-flex items-center justify-center gap-1 rounded-full border border-white/15 px-3 py-1 text-[12px] hover:border-white/35 aria-pressed:border-wp-fg aria-pressed:bg-wp-fg aria-pressed:text-black"
                  >
                    <Icon name={following ? "check" : "plus"} className="size-3" />
                    {following ? "Following" : "Follow"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {shown.length === 0 && <p className="py-6 text-center text-[14px] text-wp-muted">No category matches “{filter}”.</p>}
      </Panel>
    </ViewShell>
  );
}
