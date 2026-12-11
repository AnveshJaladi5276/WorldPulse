export type ThemeChoice = "auto" | "light" | "dark";

export const THEME_KEY = "wp-theme";
const EVENT = "wp-theme-change";

export function isThemeChoice(v: unknown): v is ThemeChoice {
  return v === "auto" || v === "light" || v === "dark";
}

/** The saved choice (defaults to following the system). */
export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isThemeChoice(v) ? v : "auto";
  } catch {
    return "auto";
  }
}

/** Saves the choice and applies it to <html data-theme>, which the CSS colour variables follow. */
export function setTheme(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* private mode: still applies for this page */
  }
  document.documentElement.dataset.theme = choice;
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeTheme(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Runs before first paint (inlined in the root layout) so the saved theme never flashes. */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");document.documentElement.dataset.theme=(t==="light"||t==="dark")?t:"auto"}catch(e){document.documentElement.dataset.theme="auto"}`;
