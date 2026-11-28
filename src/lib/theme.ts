/**
 * Appearance theme preference — System / Light / Dark.
 * Stored in localStorage, applied as `data-theme` on <html>:
 *   "light"  -> <html data-theme="light">
 *   "dark"   -> <html data-theme="dark">
 *   "system" -> no attribute; CSS follows prefers-color-scheme.
 * Default is "system". The inline script in the root layout reads the
 * same key before first paint so the page never flashes the wrong theme.
 * Mirrors the glass preference in ./glass.ts (localStorage 'oretha-glass').
 */

export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "oretha-theme";

/** Stored choice, or "system" when nothing is stored / storage fails. */
export function readThemePreference(): ThemePreference {
  try {
    const v = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
    return "system";
  } catch {
    return "system";
  }
}

/** Persist the choice and apply it to <html>. */
export function applyThemePreference(theme: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* storage unavailable — still apply for this session */
  }
  if (theme === "light" || theme === "dark") {
    document.documentElement.setAttribute("data-theme", theme);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

/**
 * Inline init script (runs in <head> order, before first paint).
 * Mirrors readThemePreference: a stored light/dark choice sets
 * data-theme immediately; system (or nothing stored) leaves the
 * attribute off so the CSS media query follows the OS.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}else{document.documentElement.removeAttribute('data-theme');}}catch(e){}})();`;
