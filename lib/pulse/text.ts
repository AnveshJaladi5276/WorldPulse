/** Words as the search compares them: no accents, lower case, punctuation as a space ("U.K." → "uk"). */
export const plainWords = (s: string) =>
  s
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.,'’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Whether `text` has words starting with `start` ("new y" is in "New York", "oman" is not in "Romania"). */
export const startsWord = (text: string, start: string) => ` ${plainWords(text)}`.includes(` ${plainWords(start)}`);

/** Puts corrected words into a search, leaving the rest (a date, capitals) as typed. */
export function correct(text: string, corrections: Record<string, string>): string {
  return text.replace(/[\p{L}\p{N}]+/gu, (w) => corrections[plainWords(w)] ?? w);
}
