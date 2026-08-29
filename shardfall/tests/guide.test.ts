import { describe, expect, it } from 'vitest';
import { sections } from '@/ui/Guide';
import { GUN_KEYS } from '@/config/guns';
import { MOUNTS } from '@/config/mounts';
import { POWERS } from '@/config/powers';
import { HAZARD_TILES } from '@/config/materials';
import thRaw from '@/i18n/th.json';
import enRaw from '@/i18n/en.json';

/**
 * The cast list, checked against the cast.
 *
 * The panel is built from the config tables rather than a written list, so what
 * can go wrong is not the markup — it is a ninth creature added to
 * `config/mounts.ts` with no line written for it. Checked against the raw
 * tables rather than through `t()` on purpose: `t()` answers a missing English
 * string with the Thai one, which is the right thing on screen and useless
 * here, since a half-Thai panel would pass.
 */

const TABLES: Record<string, Record<string, string>> = {
  th: thRaw as Record<string, string>,
  en: enRaw as Record<string, string>,
};

describe('the guide', () => {
  it('has one row for every gun, power-up, creature and obstacle', () => {
    expect(sections().map((s) => s.rows.length)).toEqual([
      GUN_KEYS.length,
      POWERS.length,
      MOUNTS.length,
      HAZARD_TILES.length,
    ]);
  });

  it('has a name and a line for every row, in both languages', () => {
    const missing: string[] = [];
    for (const [lang, table] of Object.entries(TABLES)) {
      for (const section of sections()) {
        for (const key of [section.title, ...section.rows.flatMap((r) => [r.name, r.blurb])]) {
          if (!(key in table) || table[key].trim() === '') missing.push(`${lang}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('fills in every number a line asks for', () => {
    const wrong: string[] = [];
    for (const [lang, table] of Object.entries(TABLES)) {
      for (const row of sections().flatMap((s) => s.rows)) {
        const wants = [...(table[row.blurb] ?? '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        const has = Object.keys(row.vars ?? {});
        if (wants.sort().join() !== has.sort().join()) {
          wrong.push(`${lang}: ${row.blurb} wants [${wants}], row has [${has}]`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  /*
   * Two obstacles in the same family are otherwise the same sentence twice —
   * mud and a web both slow a fall — which is the confusion the panel exists
   * to end rather than an example of it.
   */
  it('says something different about every obstacle', () => {
    const en = TABLES.en;
    const lines = sections()[3].rows.map((r) =>
      (en[r.blurb] ?? '').replace(/\{(\w+)\}/g, (_m, n: string) => String(r.vars?.[n]))
    );
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('gives every row the colour it is drawn in', () => {
    const bad = sections()
      .flatMap((s) => s.rows)
      .map((r) => r.colour)
      .filter((c) => !/^#[0-9a-f]{6}$/.test(c));
    expect(bad).toEqual([]);
  });

  it('marks the guns and nothing else, one letter each', () => {
    const [guns, ...rest] = sections();
    expect(guns.rows.map((r) => r.mark)).toEqual(
      guns.rows.map(() => expect.stringMatching(/^[A-Z]$/))
    );
    expect(new Set(guns.rows.map((r) => r.mark)).size).toBe(guns.rows.length);
    expect(rest.flatMap((s) => s.rows).every((r) => r.mark === undefined)).toBe(true);
  });
});
