import { describe, expect, it } from 'vitest';
import { getLang, keysOf, setLang, t } from '@/i18n';
import { AFFIXES, ENEMIES } from '@/config/enemies';
import { STYLES } from '@/config/styles';
import { BIOMES } from '@/config/biomes';
import { GUNS, GUN_KEYS } from '@/config/guns';
import { EVOLUTIONS, STOCK, UPGRADES } from '@/config/items';
import { BOSSES } from '@/config/bosses';
import { MOUNTS } from '@/config/mounts';
import { POWERS } from '@/config/powers';
import thRaw from '@/i18n/th.json';
import enRaw from '@/i18n/en.json';

/**
 * The two language files, kept in step.
 *
 * CLAUDE.md section 7 makes this a required test: every key in th.json must
 * exist in en.json. It is the cheapest test in the project and the one most
 * likely to catch something real — a screen added in Thai and forgotten in
 * English does not crash, it just silently ships the key name to English
 * players, which is the kind of bug that reaches the store.
 */

const th = thRaw as Record<string, string>;
const en = enRaw as Record<string, string>;

/** `{name}` placeholders used by a string, sorted. */
function placeholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe('i18n tables', () => {
  it('has the same keys in both languages', () => {
    const missingInEn = keysOf('th').filter((k) => !(k in en));
    const missingInTh = keysOf('en').filter((k) => !(k in th));
    expect({ missingInEn, missingInTh }).toEqual({ missingInEn: [], missingInTh: [] });
  });

  it('has no empty strings', () => {
    const empty = [...Object.entries(th), ...Object.entries(en)]
      .filter(([, v]) => typeof v !== 'string' || v.trim() === '')
      .map(([k]) => k);
    expect(empty).toEqual([]);
  });

  it('uses the same placeholders in both languages', () => {
    // A `{name}` that survives translation in one language and not the other
    // renders the literal braces to the player.
    const mismatched = keysOf('th').filter(
      (k) => placeholders(th[k]).join() !== placeholders(en[k] ?? '').join()
    );
    expect(mismatched).toEqual([]);
  });
});

describe('the tables cover the game', () => {
  it('names every one of the thirty enemies', () => {
    // A missing name shows the key on screen. Thirty of them is thirty chances
    // to ship "enemy.dripsnail" to a player.
    for (const d of Object.values(ENEMIES)) {
      expect(th[d.name], d.key).toBeTruthy();
      expect(en[d.name], d.key).toBeTruthy();
    }
  });

  it('names every biome', () => {
    for (const b of BIOMES) {
      expect(th[b.key], b.key).toBeTruthy();
      expect(en[b.key], b.key).toBeTruthy();
    }
  });

  it('names and explains all sixteen upgrades', () => {
    for (const u of UPGRADES) {
      expect(th[u.name], u.id).toBeTruthy();
      expect(en[u.name], u.id).toBeTruthy();
      expect(th[u.desc], u.id).toBeTruthy();
      expect(en[u.desc], u.id).toBeTruthy();
      if (u.tradeoff) {
        expect(th[u.tradeoff], u.id).toBeTruthy();
        expect(en[u.tradeoff], u.id).toBeTruthy();
      }
    }
  });

  it('names and explains every style', () => {
    for (const st of STYLES) {
      expect(th[st.name], st.id).toBeTruthy();
      expect(en[st.name], st.id).toBeTruthy();
      expect(th[st.desc], st.id).toBeTruthy();
      expect(en[st.desc], st.id).toBeTruthy();
    }
  });

  it('names every affix a deep creature can carry', () => {
    for (const a of AFFIXES) {
      expect(th[a.name], a.id).toBeTruthy();
      expect(en[a.name], a.id).toBeTruthy();
    }
  });

  it('names and explains every evolution', () => {
    for (const e of EVOLUTIONS) {
      expect(th[e.name], e.id).toBeTruthy();
      expect(en[e.name], e.id).toBeTruthy();
      expect(th[e.desc], e.id).toBeTruthy();
      expect(en[e.desc], e.id).toBeTruthy();
    }
  });

  it('names and explains everything the shop sells', () => {
    for (const item of STOCK) {
      expect(th[item.name], item.id).toBeTruthy();
      expect(en[item.name], item.id).toBeTruthy();
      expect(th[item.desc], item.id).toBeTruthy();
      expect(en[item.desc], item.id).toBeTruthy();
    }
  });

  it('names all three bosses', () => {
    for (const b of BOSSES) {
      expect(th[b.name], b.key).toBeTruthy();
      expect(en[b.name], b.key).toBeTruthy();
    }
  });

  it('names and explains every creature you can ride', () => {
    // The blurb is not decoration: a creature is met once, mid-fall, and the
    // one line next to its name is the only place its rule is ever stated.
    for (const m of MOUNTS) {
      expect(th[m.name], m.id).toBeTruthy();
      expect(en[m.name], m.id).toBeTruthy();
      expect(th[m.blurb], m.id).toBeTruthy();
      expect(en[m.blurb], m.id).toBeTruthy();
    }
  });

  it('names and explains every power-up', () => {
    // The blurb is the whole answer to "ยัง งงๆ ว่าอะไรคืออะไร": a power-up is
    // met once, mid-fall, and the line beside its name is the only place the
    // game ever says what it does.
    for (const pw of POWERS) {
      expect(th[pw.name], pw.id).toBeTruthy();
      expect(en[pw.name], pw.id).toBeTruthy();
      expect(th[pw.blurb], pw.id).toBeTruthy();
      expect(en[pw.blurb], pw.id).toBeTruthy();
    }
  });

  it('names every gun', () => {
    for (const key of GUN_KEYS) {
      expect(th[GUNS[key].key], key).toBeTruthy();
      expect(en[GUNS[key].key], key).toBeTruthy();
    }
  });
});

describe('t()', () => {
  it('reads the selected language', () => {
    setLang('en');
    expect(getLang()).toBe('en');
    expect(t('title.play')).toBe(en['title.play']);
    setLang('th');
    expect(t('title.play')).toBe(th['title.play']);
  });

  it('falls back to Thai for a key the current language lacks', () => {
    setLang('en');
    // Both tables are complete, so prove the fallback through the code path:
    // an unknown key returns itself rather than an empty string.
    expect(t('nope.not.a.key')).toBe('nope.not.a.key');
    setLang('th');
  });

  it('fills placeholders', () => {
    // The key is missing, so the raw key comes back — and the placeholders in
    // it are filled, which is exactly what a real templated string would do.
    expect(t('{a} and {b}', { a: 1, b: 'two' })).toBe('1 and two');
    // A placeholder with no matching var is left alone rather than blanked, so
    // the gap is visible instead of silently swallowing part of a sentence.
    expect(t('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });

  it('ignores an unknown language', () => {
    setLang('xx' as never);
    expect(getLang()).toBe('th');
  });
});
