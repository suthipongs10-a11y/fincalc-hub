import { describe, expect, it } from 'vitest';
import th from '@/config/i18n/th.json';
import en from '@/config/i18n/en.json';

/**
 * CLAUDE.md §1 requires English support from day one, and §7 forbids hardcoded
 * strings. These tests are the enforcement.
 */
describe('translation tables', () => {
  it('has identical key sets in both languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(th).sort());
  });

  it('has no empty strings', () => {
    for (const [k, v] of Object.entries({ ...th, ...en })) {
      expect(v, `empty value for ${k}`).not.toBe('');
    }
  });

  it('uses the same placeholders in both languages', () => {
    const holders = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();
    for (const key of Object.keys(th)) {
      expect(holders((en as Record<string, string>)[key]), `placeholders differ for ${key}`).toEqual(
        holders((th as Record<string, string>)[key])
      );
    }
  });

  it('keeps Thai text out of the English table', () => {
    const thaiRange = /[฀-๿]/;
    for (const [key, value] of Object.entries(en as Record<string, string>)) {
      // app.subtitle is intentionally the Thai title shown under the English one.
      if (key === 'app.subtitle') continue;
      expect(thaiRange.test(value), `Thai text left in en.${key}`).toBe(false);
    }
  });
});
