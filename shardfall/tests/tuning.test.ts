import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';

/**
 * `tuning.ts` against the spec that defines it.
 *
 * CLAUDE.md prints the whole table in section 5 and section 7 says changing a
 * value requires a written reason. Both rules quietly assume the code and the
 * document say the same thing — and nothing enforced that, so the moment one
 * moved the other would become a lie that reads like documentation.
 *
 * This test parses section 5 out of CLAUDE.md and compares it to the real
 * export, so drift in either direction fails the build. Changing a number now
 * means changing it in both places, which is exactly the friction section 7
 * asks for.
 */

const CLAUDE_MD = readFileSync(new URL('../CLAUDE.md', import.meta.url), 'utf8');

/** Pull the fenced ts block that follows a given `## n.` heading. */
function fencedBlock(section: string): string {
  const start = CLAUDE_MD.indexOf(`## ${section}`);
  expect(start, `section ${section} missing from CLAUDE.md`).toBeGreaterThan(-1);
  const open = CLAUDE_MD.indexOf('```ts', start);
  const close = CLAUDE_MD.indexOf('```', open + 5);
  expect(open, `no ts block under section ${section}`).toBeGreaterThan(-1);
  expect(close).toBeGreaterThan(open);
  return CLAUDE_MD.slice(open + 5, close);
}

/** Evaluate the object literal in the spec block. Repo content, not input. */
function specTable(): unknown {
  const block = fencedBlock('5.').replace(/\/\/.*$/gm, '');
  const body = block.slice(block.indexOf('{'), block.lastIndexOf('}') + 1);
  return new Function(`return (${body})`)() as unknown;
}

describe('tuning table', () => {
  it('matches CLAUDE.md section 5 exactly', () => {
    // toEqual compares both ways: a value that drifts fails, and so does a key
    // added to one side only.
    expect(T).toEqual(specTable());
  });

  it('carries the performance budget from CLAUDE.md section 3', () => {
    // Section 3 states the budget in prose and section 5 repeats it as numbers
    // the debug overlay checks against. They have to agree.
    const line = /draw calls ≤ (\d+).*?≤ (\d+)k.*?≤ (\d+).*?≤ (\d+)/.exec(CLAUDE_MD);
    expect(line, 'section 3 budget line not found').not.toBeNull();
    const [, calls, kTris, debris, particles] = line as RegExpExecArray;
    expect(T.BUDGET).toEqual({
      drawCalls: Number(calls),
      tris: Number(kTris) * 1000,
      debris: Number(debris),
      particles: Number(particles),
    });
  });

  it('keeps the grid consistent with the logical screen', () => {
    // The play area is COLS tiles wide including the two wall columns, and that
    // has to be the full logical width or the walls sit off screen.
    expect(T.COLS * T.TILE).toBe(T.W);
  });
});
