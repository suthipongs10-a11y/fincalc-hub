import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/en.json';
import th from '@/i18n/th.json';
import { CHARACTERS } from '@/config/characters';
import { MOUNTS } from '@/config/mounts';
import { SCENES } from '@/config/stages';

/**
 * Text, and the two ways it goes wrong.
 *
 * One is a key that exists in one language and not the other — the English
 * build then shows a raw `hud.combo` to a player. The other is a string that
 * never went through i18n at all, which is invisible until someone switches
 * language and finds half the screen still in Thai. The second check is the
 * one that actually earns its keep, because nothing else catches it.
 */

const thKeys = Object.keys(th as Record<string, string>);
const enKeys = Object.keys(en as Record<string, string>);

describe('the two dictionaries agree', () => {
  it('has the same keys in both', () => {
    expect(new Set(enKeys)).toEqual(new Set(thKeys));
  });

  it('leaves nothing empty', () => {
    for (const [k, v] of Object.entries(th as Record<string, string>)) expect(v.length, `th.${k}`).toBeGreaterThan(0);
    for (const [k, v] of Object.entries(en as Record<string, string>)) expect(v.length, `en.${k}`).toBeGreaterThan(0);
  });

  it('uses the same placeholders in both', () => {
    const holes = (s: string) => (s.match(/\{(\w+)\}/g) ?? []).sort().join(',');
    for (const k of thKeys) {
      expect(holes((en as Record<string, string>)[k]), `placeholders differ for ${k}`).toBe(
        holes((th as Record<string, string>)[k])
      );
    }
  });
});

describe('everything nameable has a name', () => {
  it('names every character', () => {
    for (const c of CHARACTERS) expect(thKeys, `char.${c.key}`).toContain(`char.${c.key}`);
  });

  it('names every mount and explains its rule', () => {
    for (const m of MOUNTS) {
      expect(thKeys, `mount.${m.key}`).toContain(`mount.${m.key}`);
      expect(thKeys, `mount.rule.${m.rule}`).toContain(`mount.rule.${m.rule}`);
    }
  });

  it('names every scene', () => {
    for (const s of SCENES) expect(thKeys, `scene.${s.key}`).toContain(`scene.${s.key}`);
  });
});

describe('no text escapes i18n', () => {
  /** Every .ts file under src, minus the dictionaries themselves. */
  function sources(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) {
      if (entry.name === 'i18n') continue;
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) sources(path, out);
      else if (entry.name.endsWith('.ts')) out.push(path);
    }
    return out;
  }

  it('has no Thai text sitting in a source file', () => {
    const thai = /[\u0E00-\u0E7F]/;
    const offenders: string[] = [];
    for (const file of sources('../src')) {
      const text = readFileSync(new URL(file, import.meta.url), 'utf8');
      text.split('\n').forEach((line, i) => {
        // Comments are written in English by CLAUDE.md §7, but a Thai quote
        // from the owner in one is documentation, not UI — several of the
        // config files open by quoting the request they exist to answer. Only
        // code counts, so strip line comments, inline block comments, and the
        // ` * ` continuation lines of a block comment.
        if (/^\s*[*/]/.test(line)) return;
        const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
        if (thai.test(code)) offenders.push(`${file}:${i + 1} ${line.trim()}`);
      });
    }
    expect(offenders, `Thai text outside i18n:\n${offenders.join('\n')}`).toEqual([]);
  });
});
