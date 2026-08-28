/**
 * Two languages from M0, because retrofitting one is how hard-coded strings get
 * into a build. CLAUDE.md §7: no user-visible text anywhere but here.
 */
import en from './en.json';
import th from './th.json';

export type Lang = 'th' | 'en';
type Dict = Record<string, string>;

const DICTS: Record<Lang, Dict> = { th: th as Dict, en: en as Dict };
const KEY = 'phipunch.lang';

let current: Lang = 'th';

export function initLang(): Lang {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    saved = null;
  }
  if (saved === 'th' || saved === 'en') current = saved;
  // No sniffing the browser locale. CLAUDE.md §1 makes Thai the default
  // outright, and guessing from `navigator.language` meant the game opened in
  // English on the owner's own machine and on every artifact build.
  return current;
}

export function lang(): Lang {
  return current;
}

export function setLang(l: Lang): void {
  current = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* private mode: the choice just does not outlive the session */
  }
}

/**
 * Look up a key, filling `{name}` placeholders.
 *
 * A missing key returns the key itself rather than an empty string: a screen
 * reading `hud.combo` is a bug report, a blank one is a mystery.
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = DICTS[current][key] ?? DICTS.th[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
