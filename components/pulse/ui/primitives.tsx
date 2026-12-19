"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { NEWS_IMAGES } from "@/lib/assets/newsImages";
import { floatStyle } from "@/lib/pulse/ui/float";
import { countryName } from "@/lib/pulse/data/geography";
import { formatRange } from "@/lib/pulse/dates";
import { originalLink } from "@/lib/pulse/sources";
import { pulseActions, usePulseState } from "@/lib/pulse/store";
import type { Story } from "@/lib/pulse/types";
import { usePulse } from "../PulseProvider";
import { Icon } from "./Icon";

const IMAGE_BY_ID = new Map(NEWS_IMAGES.map((i) => [i.id, i]));
export const imageFor = (s: Story) => (s.image ? IMAGE_BY_ID.get(s.image.id) : undefined);

/**
 * A floating glass panel in front of the globe (Glass Float). `depth` keeps the hierarchy:
 * 3 = primary sections (nearest, deepest shadow), 2 = standard, 1 = small or secondary ones.
 * Each panel drifts on its own slow cycle, keyed by its label so neighbours move out of step.
 */
export function Panel({
  children,
  className = "",
  as: Tag = "section",
  depth = 2,
  floatKey,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "aside";
  depth?: 1 | 2 | 3;
  floatKey?: string;
  id?: string;
  role?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const key = floatKey ?? rest["aria-labelledby"] ?? rest.id ?? rest["aria-label"] ?? className;
  return (
    <Tag {...rest} style={floatStyle(key, depth)} className={`wp-glass wp-glass-${depth} wp-float pointer-events-auto ${className}`}>
      {children}
    </Tag>
  );
}

/** What the news on screen is, in a few words (shown on every section). */
export function useDataLabel(): string {
  const { data } = usePulse();
  return data.ingested > 0 ? "Curated archive + live sources" : "Demo data · not live";
}

export function DataBadge() {
  return <DemoBadge>{useDataLabel()}</DemoBadge>;
}

export function relativeTime(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function DemoBadge({ children = "Demo data · not live" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-2xl border border-dashed border-wp-line px-2.5 py-0.5 font-label text-[12px] tracking-[0.14em] text-wp-muted uppercase">
      <span aria-hidden className="size-1 shrink-0 rounded-full bg-wp-muted" />
      {children}
    </span>
  );
}

export function SectionHeader({ id, eyebrow, title, action, badge, intro }: { id?: string; eyebrow: string; title: string; action?: ReactNode; badge?: ReactNode; intro?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <p className="font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase">{eyebrow}</p>
        <h2 id={id} tabIndex={-1} className="mt-1.5 font-display text-[clamp(1.35rem,2.2vw,1.85rem)] leading-tight font-extrabold tracking-[-0.01em]">
          {title}
        </h2>
        {intro && <p className="mt-1.5 max-w-2xl text-[13.5px] text-wp-fg/65">{intro}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {badge ?? <DataBadge />}
        {action}
      </div>
    </header>
  );
}

export function TextButton({ children, onClick, className = "" }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={`wp-touch group inline-flex items-center gap-1.5 text-[13px] font-semibold text-wp-fg/85 hover:text-wp-fg ${className}`}>
      {children}
      <Icon name="arrow" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

export function Chip({ active, onClick, children, title }: { active?: boolean; onClick?: () => void; children: ReactNode; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className="wp-touch rounded-full border border-white/12 px-3 py-1 text-[12.5px] text-wp-fg/75 transition-colors hover:border-white/30 hover:text-wp-fg aria-pressed:border-wp-fg aria-pressed:bg-wp-fg aria-pressed:text-black"
    >
      {children}
    </button>
  );
}

export function StoryMeta({ story, compact = false }: { story: Story; compact?: boolean }) {
  const { navigate, service } = usePulse();
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-wp-muted">
      <button type="button" onClick={() => navigate("explore", { category: story.category })} className="font-label tracking-[0.12em] text-wp-fg/80 uppercase hover:text-wp-fg">
        {service.taxonomy.name(story.category, true)}
      </button>
      <span aria-hidden>·</span>
      <span>{story.countries.slice(0, compact ? 1 : 3).map(countryName).join(", ")}</span>
      <span aria-hidden>·</span>
      {story.publishedAt ? (
        <time dateTime={story.publishedAt} title={new Date(story.publishedAt).toLocaleString()} suppressHydrationWarning>
          {relativeTime(story.publishedAt)}
        </time>
      ) : (
        <time dateTime={story.date.value}>{formatRange(story.date, story.endDate)}</time>
      )}
      {!compact && (
        <>
          <span aria-hidden>·</span>
          <span>{[...new Set(story.sources.map((s) => s.publisher))].join(", ")}</span>
        </>
      )}
    </p>
  );
}

/** Straight to the original article (or document) at its publisher. */
export function OriginalLink({ story }: { story: Story }) {
  const o = originalLink(story);
  if (!o) return null;
  return (
    <a
      href={o.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open the original at ${o.publisher} (${o.host})`}
      className="wp-touch inline-flex min-w-0 items-center gap-1 text-[12px] text-wp-muted underline decoration-white/20 underline-offset-4 hover:text-wp-fg"
    >
      <span className="sr-only">Original article at </span>
      <span className="truncate">{o.publisher}</span>
      <Icon name="external" className="size-3 shrink-0" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function SaveButton({ id, className = "" }: { id: string; className?: string }) {
  const { saved } = usePulseState();
  const on = saved.some((x) => x.id === id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        pulseActions.toggleSaved(id);
      }}
      aria-pressed={on}
      aria-label={on ? "Remove from saved stories" : "Save story"}
      title={on ? "Saved" : "Save"}
      className={`wp-touch grid size-8 shrink-0 place-items-center rounded-full border border-white/12 text-wp-fg/70 transition-colors hover:border-white/35 hover:text-wp-fg aria-pressed:border-wp-fg aria-pressed:bg-wp-fg aria-pressed:text-black ${className}`}
    >
      <Icon name="bookmark" className="size-[15px]" />
    </button>
  );
}

export function StoryImage({ story, sizes, className = "", priority = false }: { story: Story; sizes: string; className?: string; priority?: boolean }) {
  const im = imageFor(story);
  const small = /^\d+px$/.test(sizes) && parseInt(sizes) <= 160;
  if (!im) {
    return (
      <div className={`relative grid place-items-center overflow-hidden bg-[#0d0d0c] ${className}`} aria-hidden>
        <span className="wp-logo block aspect-[883/664] w-10 opacity-15" />
      </div>
    );
  }
  return (
    <div className={`relative overflow-hidden bg-[#0d0d0c] ${className}`}>
      <Image src={sizes.includes("100vw") || sizes.includes("60vw") ? im.src : im.srcSmall} alt={im.title} fill sizes={sizes} priority={priority} className="object-cover" />
      {story.image?.illustrative && (
        <span
          title="Illustrative photo: related, but not of this exact moment"
          className={`wp-glass-chip absolute rounded-full font-label tracking-[0.1em] text-wp-fg/80 uppercase ${small ? "bottom-1 left-1 px-1.5 text-[12px]" : "bottom-2 left-2 px-2 py-0.5 text-[12px]"}`}
        >
          {small ? "Illus." : "Illustrative photo"}
        </span>
      )}
    </div>
  );
}

type Variant = "lead" | "feature" | "compact" | "line";

/**
 * One story, in the size that fits its place in the editorial hierarchy. Reports from publishers
 * have no photo: their cards are set in type alone, rather than around an empty picture.
 */
export function StoryCard({ story, variant, headingLevel = 3 }: { story: Story; variant: Variant; headingLevel?: 2 | 3 | 4 }) {
  const { openStory } = usePulse();
  const H = `h${headingLevel}` as "h3";
  const open = () => openStory(story.id);
  const photo = !!imageFor(story);
  const title = (cls: string) => (
    <H className={cls}>
      <button type="button" onClick={open} className="text-left hover:underline hover:decoration-white/30 hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wp-fg/50">
        {story.headline}
      </button>
    </H>
  );

  if (variant === "lead")
    return (
      <article className={`wp-glass-inset min-w-0 grid h-full overflow-hidden rounded-[20px] ${photo ? "grid-rows-[auto_1fr]" : ""}`}>
        {photo && (
          <button type="button" onClick={open} tabIndex={-1} aria-hidden className="block">
            <StoryImage story={story} sizes="(min-width: 1024px) 60vw, 100vw" className="aspect-[16/9]" priority />
          </button>
        )}
        <div className="flex flex-col gap-3 p-5 sm:p-7">
          <StoryMeta story={story} />
          {title(`font-display leading-[1.05] font-extrabold tracking-[-0.015em] ${photo ? "text-[clamp(1.5rem,2.8vw,2.35rem)]" : "text-[clamp(1.7rem,3.6vw,3.1rem)] text-balance"}`)}
          <p className="max-w-2xl text-[15px] leading-relaxed text-wp-fg/75">{story.summary}</p>
          <div className="mt-auto flex items-center justify-between gap-3 pt-2">
            <TextButton onClick={open}>Read more</TextButton>
            <span className="ml-auto flex min-w-0 items-center gap-3">
              <OriginalLink story={story} />
              <SaveButton id={story.id} />
            </span>
          </div>
        </div>
      </article>
    );

  if (variant === "feature")
    return (
      <article className="wp-glass-inset min-w-0 flex h-full flex-col overflow-hidden rounded-[16px]">
        {photo && (
          <button type="button" onClick={open} tabIndex={-1} aria-hidden className="block">
            <StoryImage story={story} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="aspect-[3/2]" />
          </button>
        )}
        <div className="flex flex-1 flex-col gap-2 p-4">
          <StoryMeta story={story} compact />
          {title(photo ? "text-[16px] leading-snug font-semibold" : "font-display text-[21px] leading-[1.15] font-extrabold tracking-[-0.01em] text-balance")}
          <p className={`text-[13px] ${photo ? "line-clamp-3" : "line-clamp-6"} leading-relaxed text-wp-fg/65`}>{story.summary}</p>
          <div className="mt-auto flex items-center justify-between gap-3 pt-2">
            <TextButton onClick={open} className="shrink-0">
              Read more
            </TextButton>
            <span className="ml-auto flex min-w-0 items-center gap-2.5">
              <OriginalLink story={story} />
              <SaveButton id={story.id} />
            </span>
          </div>
        </div>
      </article>
    );

  if (variant === "compact")
    return (
      <article className="flex min-w-0 gap-3.5">
        {photo && (
          <button type="button" onClick={open} tabIndex={-1} aria-hidden className="shrink-0">
            <StoryImage story={story} sizes="120px" className="aspect-square w-[84px] rounded-xl" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <StoryMeta story={story} compact />
          {title("mt-1 text-[14.5px] leading-snug font-semibold")}
          <p className="mt-1 flex">
            <OriginalLink story={story} />
          </p>
        </div>
        <SaveButton id={story.id} className="mt-0.5" />
      </article>
    );

  return (
    <article className="flex min-w-0 items-start gap-3">
      <div className="min-w-0 flex-1">
        {title("text-[14.5px] leading-snug font-medium")}
        <div className="mt-1 flex flex-wrap items-center gap-x-3">
          <StoryMeta story={story} compact />
          <OriginalLink story={story} />
        </div>
      </div>
      <SaveButton id={story.id} />
    </article>
  );
}
