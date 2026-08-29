import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';

/**
 * `T` and CLAUDE.md §5 must say the same thing.
 *
 * The owner's file is the contract; this file is what the game actually runs
 * on. Two copies of the same numbers drift the first time someone tunes one in
 * a hurry, and the failure is silent — the game plays differently from its own
 * documentation and nobody notices for weeks. So the test reads §5 back out of
 * CLAUDE.md and compares the whole structure, which makes the drift loud.
 *
 * Comparing the whole object rather than a list of named numbers matters more
 * than it looks: the first version of this test flattened both sides into
 * key/value pairs and quietly compared the wrong `base` to the wrong `base`,
 * because SPAWN and ENEMY_SPD both have one. A structural compare cannot make
 * that mistake, and it also catches a key being added to one side only.
 */

/** Lift §5's object literal out of the markdown and parse it as data. */
function tuningFromDoc(): unknown {
  const md = readFileSync(new URL('../CLAUDE.md', import.meta.url), 'utf8');
  const start = md.indexOf('export const T = {');
  expect(start, 'CLAUDE.md §5 no longer contains `export const T = {`').toBeGreaterThan(0);
  const end = md.indexOf('```', start);
  const body = md
    .slice(start + 'export const T = '.length, end)
    .trim()
    .replace(/;$/, '');
  // The literal is JS, not JSON. Two differences: the keys are bare, and it
  // ends objects with a trailing comma the way every hand-written TS file does.
  const json = body
    .replace(/([{,]\s*)([A-Za-z_]\w*|\d+)\s*:/g, '$1"$2":')
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(json);
}

describe('tuning matches CLAUDE.md §5', () => {
  it('is exactly the object the owner wrote', () => {
    // JSON.parse gives plain arrays and objects; `T` is `as const`. toEqual
    // compares by value, which is the question being asked.
    expect(tuningFromDoc()).toEqual(T);
  });
});
