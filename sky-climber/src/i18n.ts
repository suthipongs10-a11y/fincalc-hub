import th from '@/config/i18n/th.json';
import en from '@/config/i18n/en.json';
import { loadSave, updateSave } from '@/systems/save';

/**
 * Tiny i18n layer. Thai is the source language and English is kept at full key
 * parity from day one (CLAUDE.md §1), enforced by tests/i18n.test.ts.
 * No screen may hardcode display text.
 */

export type Lang = 'th' | 'en';

const TABLES: Record<Lang, Record<string, string>> = { th, en };

let current: Lang = 'th';

export function initI18n(): Lang {
  const saved = loadSave().settings.lang;
  current = saved === 'en' ? 'en' : 'th';
  return current;
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  updateSave((s) => {
    s.settings.lang = lang;
  });
}

/** Look up a key and substitute `{name}` placeholders. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const table = TABLES[current] ?? TABLES.th;
  let out = table[key] ?? TABLES.th[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}

export function allKeys(lang: Lang): string[] {
  return Object.keys(TABLES[lang]);
}
