"use client";

import { useMemo, useState } from "react";
import { CATEGORIES, CATEGORY_BY_SLUG } from "@/lib/pulse/data/categories";
import { pulseActions, usePulseState } from "@/lib/pulse/store";
import { href, usePulse } from "../PulseProvider";
import { Icon } from "../ui/Icon";
import { Chip, Panel, StoryCard, TextButton } from "../ui/primitives";
import { ViewShell } from "./ExploreView";

export function FollowButton({ kind, value, label }: { kind: "countries" | "categories" | "topics"; value: string; label: string }) {
  const { follows } = usePulseState();
  const on = follows[kind].includes(value);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => pulseActions.toggleFollow(kind, value)}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-[13px] font-semibold transition-colors hover:border-white/40 aria-pressed:border-wp-fg aria-pressed:bg-wp-fg aria-pressed:text-black"
    >
      <Icon name={on ? "check" : "plus"} className="size-3.5" />
      {on ? `Following ${label}` : `Follow ${label}`}
    </button>
  );
}

/** Categories: search the list, open one to see its stories, follow it, jump to related ones. */
export function CategoriesView() {
  const { service, route, setParams, navigate } = usePulse();
  const [filter, setFilter] = useState("");
  const { follows } = usePulseState();
  const selected = route.params.c ? CATEGORY_BY_SLUG.get(route.params.c) : undefined;
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of service.query()) m.set(s.category, (m.get(s.category) ?? 0) + 1);
    return m;
  }, [service]);
  const shown = CATEGORIES.filter((c) => (c.name + " " + c.description).toLowerCase().includes(filter.trim().toLowerCase()));

  if (selected) {
    const stories = service.query({ category: selected.slug, sort: route.params.sort === "significance" ? "significance" : "newest" });
    return (
      <ViewShell eyebrow="Category" title={selected.name} intro={selected.description}>
        <Panel as="div" className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <FollowButton kind="categories" value={selected.slug} label={selected.short} />
            <Chip active={route.params.sort !== "significance"} onClick={() => setParams({ c: selected.slug })}>
              Newest
            </Chip>
            <Chip active={route.params.sort === "significance"} onClick={() => setParams({ c: selected.slug, sort: "significance" })}>
              Most significant
            </Chip>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-wp-muted">
            Related:
            {selected.related.map((r) => (
              <a key={r} href={href("categories", { c: r })} className="rounded-full border border-white/12 px-3 py-1 text-wp-fg/80 hover:border-white/30 hover:text-wp-fg">
                {CATEGORY_BY_SLUG.get(r)?.name}
              </a>
            ))}
          </div>
        </Panel>
        <Panel as="div" className="p-4 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <p className="text-[13px] text-wp-muted">
              {stories.length} {stories.length === 1 ? "story" : "stories"}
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
            <p className="py-8 text-center text-[14px] text-wp-muted">No stories in this category yet. Follow it to hear when there are.</p>
          )}
        </Panel>
      </ViewShell>
    );
  }

  return (
    <ViewShell eyebrow="Categories" title="Every subject" intro={`${CATEGORIES.length} categories. Follow the ones you care about to shape My Pulse and your alerts.`}>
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
            placeholder="Search categories"
            className="h-10 w-full rounded-full border border-white/15 bg-black/70 pr-3 pl-10 text-[14px] placeholder:text-wp-muted focus:border-wp-fg/50 focus:outline-none"
          />
        </div>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((c) => {
            const following = follows.categories.includes(c.slug);
            return (
              <li key={c.slug} className="flex flex-col rounded-2xl border border-white/[0.08] bg-black/40 p-4">
                <a href={href("categories", { c: c.slug })} className="group">
                  <h2 className="text-[15.5px] font-semibold group-hover:underline group-hover:underline-offset-4">{c.name}</h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-wp-muted">{c.description}</p>
                </a>
                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <span className="text-[12px] text-wp-muted tabular-nums">{counts.get(c.slug) ?? 0} stories</span>
                  <button
                    type="button"
                    aria-pressed={following}
                    aria-label={following ? `Unfollow ${c.name}` : `Follow ${c.name}`}
                    onClick={() => pulseActions.toggleFollow("categories", c.slug)}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-[12px] hover:border-white/35 aria-pressed:border-wp-fg aria-pressed:bg-wp-fg aria-pressed:text-black"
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
