import th from '@/i18n/th.json';
import en from '@/i18n/en.json';

/**
 * Translation.
 *
 * CLAUDE.md section 1 requires both languages from the first commit and forbids
 * hardcoded strings in the UI. Shipping one language and "adding the other
 * later" is what makes a game permanently monolingual: the second language
 * stops being a file and becomes an audit of every screen.
 *
 * A missing key returns the key itself rather than an empty string, so a gap
 * shows up on screen instead of silently rendering nothing — and `tests/` fails
 * the build if the two files ever drift apart.
 */
export const LANGS = ['th', 'en'] as const;
export type Lang = (typeof LANGS)[number];

const TABLES: Record<Lang, Record<string, string>> = { th, en };

/** Thai is the default; section 1 names it as the primary language. */
const DEFAULT: Lang = 'th';
const STORAGE_KEY = 'shardfall.lang';

let current: Lang = DEFAULT;

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  current = LANGS.includes(lang) ? lang : DEFAULT;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, current);
  } catch {
    /* a private window still gets the language, just not the memory of it */
  }
  // Guarded: `src/core/` and the i18n table must both run in the DOM-less
  // node test environment, so nothing here may assume a document exists.
  const doc = globalThis.document as Document | undefined;
  if (doc) doc.documentElement.lang = current;
}

/**
 * Read the player's stored choice, else Thai.
 *
 * Deliberately NOT the device language. Section 1 names `th` as the default and
 * the switch sits on the title screen, one tap away, so guessing from the
 * locale buys very little — and it costs a game whose first screen differs by
 * device, which is also a test that passes or fails depending on the machine
 * running it. Whether an English device should open in English on first launch
 * is written up as a question in STATUS.md.
 */
export function initI18n(): Lang {
  let stored: string | null = null;
  try {
    stored = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    stored = null;
  }
  setLang((stored as Lang) ?? DEFAULT);
  return current;
}

/** Look up a key. `vars` fills `{name}` placeholders. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = TABLES[current][key] ?? TABLES[DEFAULT][key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in vars ? String(vars[name]) : m
  );
}

/**
 * The English string for a key, whatever language the game is set to.
 *
 * One place uses this and it is deliberate. The owner asked for the on-screen
 * announcements — the biome you just fell into, the buff you just picked up —
 * to be English-forward: "เน้นภาษาอังกฤษ". That is an arcade convention rather
 * than a translation failure: the big word across the screen is the name of the
 * thing, and STAGE CLEAR reads as a game shouting at you in a way that a
 * translated equivalent does not. The line UNDER it, which is the part that
 * says what the thing actually does, still goes through `t()` in the player's
 * own language.
 *
 * Not a way around section 1. Every key this reaches is in both files, checked
 * by the same test as everything else; this picks one of the two on purpose.
 */
export function tEn(key: string): string {
  return TABLES.en[key] ?? TABLES[DEFAULT][key] ?? key;
}

/** Every key in a table, for the test that keeps the two files in step. */
export function keysOf(lang: Lang): string[] {
  return Object.keys(TABLES[lang]).sort();
}
