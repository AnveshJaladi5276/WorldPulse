/** The WORLD PULSE mark: the supplied PULSE logo (recoloured to ivory) and the name. */
export function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <span role="img" aria-label="PULSE logo" className="wp-logo block h-9 w-12" />
      <span className="font-display text-base font-extrabold tracking-[0.02em]">WORLD PULSE</span>
    </div>
  );
}

export const TAGLINE = "THE WORLD, IN EVERY PULSE";

/** Centred brand block above the sign-in card: logo, name and tagline. */
export function BrandHero() {
  return (
    <div className="flex flex-col items-center text-center">
      <span role="img" aria-label="PULSE logo" className="wp-logo block aspect-[883/664] w-[clamp(6.5rem,min(15vw,17vh),11.5rem)]" />
      <h1 className="mt-4 font-display text-[clamp(1.6rem,min(3.6vw,5.2vh),2.9rem)] leading-none font-extrabold tracking-[0.2em] [margin-right:-0.2em]">
        WORLD PULSE
      </h1>
      <p className="mt-4 flex items-center gap-4 font-medium text-[clamp(0.72rem,1.25vw,1.02rem)] tracking-[0.26em] whitespace-nowrap text-wp-fg/90 sm:gap-5">
        <span aria-hidden className="hidden h-px w-[clamp(2rem,5vw,4.5rem)] shrink-0 bg-wp-fg/70 sm:block" />
        {TAGLINE}
        <span aria-hidden className="hidden h-px w-[clamp(2rem,5vw,4.5rem)] shrink-0 bg-wp-fg/70 sm:block" />
      </p>
    </div>
  );
}
