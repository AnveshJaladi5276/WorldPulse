"use client";

import { useState } from "react";
import {
  backgroundSources,
  isVerified,
  monogram,
  originalSources,
  PUBLISHER_TYPE_LABEL,
  readLabel,
  shortUrl,
  sourceMeta,
  sourceStatus,
} from "@/lib/pulse/sources";
import type { SourceLink, Story } from "@/lib/pulse/types";
import { Icon } from "../ui/Icon";
import { imageFor } from "../ui/primitives";

const SHOWN = 3;
const label = "font-label text-[12px] tracking-[0.24em] text-wp-muted uppercase";

/**
 * "Original sources": the reports and documents a story rests on, primary first. Wikipedia is
 * never listed here (see BackgroundReading). A check means the page was opened and read, not that
 * its claims were proved, and the wording says so. Nothing is presented as checked unless a real check
 * was recorded; headlines and dates appear only once they were read from the page.
 */
export function OriginalSources({ story }: { story: Story }) {
  const originals = originalSources(story);
  const status = sourceStatus(story);
  const [all, setAll] = useState(false);
  const shown = all ? originals : originals.slice(0, SHOWN);
  return (
    <section aria-labelledby="reader-sources">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="reader-sources" className={label}>
          Original sources
        </h3>
        {status === "verified" && <span className="text-[12px] text-wp-fg/70">We opened and read these pages</span>}
      </div>

      {status !== "verified" && (
        <div role="note" className="mt-2 flex gap-3 rounded-xl border border-dashed border-white/20 px-4 py-3">
          <Icon name="info" className="mt-0.5 size-4 shrink-0 text-wp-muted" />
          <p className="text-[12.5px] leading-relaxed text-wp-muted">
            <strong className="block text-[13px] font-semibold text-wp-fg/90">
              {status === "partly-verified" ? "Some links haven't been checked" : "Links not checked yet"}
            </strong>
            {originals.length === 0
              ? "No original report or official document has been linked to this story yet. Only background reading is available below."
              : status === "partly-verified"
                ? "We haven't opened and read the ones marked “Link not checked”."
                : "We haven't opened and read the pages below, so their headlines and dates may be missing or differ."}
          </p>
        </div>
      )}

      {originals.length > 0 && (
        <ol className="mt-3 flex flex-col divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
          {shown.map((s) => (
            <SourceRow key={s.url} link={s} />
          ))}
        </ol>
      )}
      {originals.length > SHOWN && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-2 rounded-full border border-white/12 px-3.5 py-1.5 text-[12.5px] text-wp-fg/80 hover:border-white/30 hover:text-wp-fg"
        >
          {all ? "Show fewer" : `Show all ${originals.length} sources`}
        </button>
      )}
    </section>
  );
}

function SourceRow({ link }: { link: SourceLink }) {
  const verified = isVerified(link);
  const role = link.role === "secondary" ? "Independent report" : "Primary source";
  return (
    <li>
      <a href={link.url} target="_blank" rel="noopener noreferrer" className="group flex gap-3.5 px-4 py-3.5 hover:bg-white/[0.035] focus-visible:bg-white/[0.035]">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.04] font-display text-[12px] font-bold tracking-wide text-wp-fg/85">
          {monogram(link.publisher)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13.5px] font-semibold text-wp-fg">{link.publisher}</span>
            {link.publisherType && <span className="text-[12px] text-wp-muted">{PUBLISHER_TYPE_LABEL[link.publisherType]}</span>}
            <span className="rounded-full border border-white/15 px-2 py-px font-label text-[12px] tracking-[0.14em] text-wp-fg/75 uppercase">{role}</span>
            <span
              className={
                verified
                  ? "rounded-full border border-wp-fg/60 px-2 py-px font-label text-[12px] tracking-[0.14em] text-wp-fg uppercase"
                  : "rounded-full border border-dashed border-white/30 px-2 py-px font-label text-[12px] tracking-[0.14em] text-wp-muted uppercase"
              }
              title={verified && link.checked ? `Opened and read on ${link.checked.on} (${link.checked.method === "browser" ? "in a browser" : "automatically"})` : undefined}
            >
              {verified ? "Link checked" : link.verification === "unreachable" ? "Page not reachable" : "Link not checked"}
            </span>
          </span>
          {link.headline ? (
            <span className="text-[14.5px] leading-snug text-wp-fg/90">{link.headline}</span>
          ) : (
            <span className="truncate text-[13px] text-wp-fg/70">{shortUrl(link.url)}</span>
          )}
          <span className="text-[12px] text-wp-muted">{sourceMeta(link)}</span>
          <span className="mt-0.5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-wp-fg/85 group-hover:text-wp-fg">
            {readLabel(link)}
            <Icon name="external" className="size-3.5" />
            <span className="sr-only">(opens in a new tab)</span>
          </span>
        </span>
      </a>
    </li>
  );
}

/** Wikipedia and other reference reading: collapsed, small, and never called an original source. */
export function BackgroundReading({ story }: { story: Story }) {
  const links = backgroundSources(story);
  if (links.length === 0) return null;
  return (
    <details className="group rounded-xl border border-white/[0.07] px-4 py-2.5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[12.5px] text-wp-muted hover:text-wp-fg [&::-webkit-details-marker]:hidden">
        <span>
          <span className={label}>Background reading</span>
          <span className="ml-2">({links.length})</span>
        </span>
        <Icon name="chevron" className="size-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <p className="mt-2 text-[12px] leading-relaxed text-wp-muted">General reference for context. It is not an original report of this story.</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {links.map((l) => (
          <li key={l.url}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-wp-fg/80 underline decoration-white/20 underline-offset-2 hover:text-wp-fg">
              {l.publisher}: {shortUrl(l.url).replace(/^[^/]+\/(wiki\/)?/, "").replace(/_/g, " ")}
              <Icon name="external" className="size-3" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Who took the photo, its licence and where it comes from; and whether it shows this exact moment. */
export function ImageCredits({ story }: { story: Story }) {
  const im = imageFor(story);
  if (!im) return null;
  return (
    <section aria-labelledby="reader-image-credits" className="border-t border-white/[0.07] pt-4">
      <h3 id="reader-image-credits" className={label}>
        Image credits
      </h3>
      <p className="mt-2 text-[12.5px] leading-relaxed text-wp-muted">
        <span className="text-wp-fg/85">{im.title}</span>
        {" · "}
        {im.author}
        {" · "}
        <a href={im.licenseUrl} target="_blank" rel="noopener noreferrer license" className="underline decoration-white/25 underline-offset-2 hover:text-wp-fg">
          {im.license}
        </a>
        {" · "}
        <a href={im.sourcePage} target="_blank" rel="noopener noreferrer" className="underline decoration-white/25 underline-offset-2 hover:text-wp-fg">
          Source
        </a>
        {story.image?.illustrative && <span className="block">Illustrative photo: related to the story, not taken at this exact moment.</span>}
      </p>
    </section>
  );
}
