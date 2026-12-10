import data from "./newsImages.json";

export interface NewsImage {
  id: string;
  category: string;
  title: string;
  src: string;
  srcSmall: string;
  license: string;
  licenseUrl: string;
  author: string;
  sourcePage: string;
  date: string;
}

/** User-approved, freely licensed news photography (see ASSET_CREDITS.md). */
export const NEWS_IMAGES: NewsImage[] = data;

/**
 * Picks `count` images spread evenly across the list, so a reduced (mobile) gallery still covers
 * every category rather than just the first few.
 */
export function pickImages(count: number): NewsImage[] {
  if (count >= NEWS_IMAGES.length) return NEWS_IMAGES;
  const out: NewsImage[] = [];
  for (let i = 0; i < count; i++) out.push(NEWS_IMAGES[Math.floor((i * NEWS_IMAGES.length) / count)]);
  return out;
}
