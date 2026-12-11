/** The WORLD PULSE mark: the supplied PULSE logo (recoloured to the theme) and the name. */
export function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <span role="img" aria-label="PULSE logo" className="wp-logo block h-9 w-12" />
      <span className="font-display text-base font-extrabold tracking-[0.02em]">WORLD PULSE</span>
    </div>
  );
}

/** Left-column editorial copy. */
export function BrandCopy() {
  return (
    <div className="max-w-xl">
      <p className="font-label text-[11px] tracking-[0.32em] text-wp-muted uppercase">Global news platform</p>
      <h1 className="mt-5 font-display text-[clamp(2.6rem,5.2vw,4.6rem)] leading-[0.95] font-black tracking-[-0.02em] uppercase">
        The world,
        <br />
        in every
        <br />
        pulse.
      </h1>
      <span aria-hidden className="mt-7 block h-0.5 w-9 bg-wp-fg" />
      <p className="mt-7 max-w-md text-[15px] leading-relaxed text-wp-fg/80">
        A global news platform for today and beyond — covering current events, past stories, and the people, ideas, and changes
        that shape our world.
      </p>
    </div>
  );
}

/** Section names. Plain text until those sections exist, so there are no dead links. */
export function BrandSections() {
  return (
    <p className="text-xs text-wp-muted" aria-label="Sections">
      News <span aria-hidden>·</span> Archive <span aria-hidden>·</span> Global Updates
    </p>
  );
}
