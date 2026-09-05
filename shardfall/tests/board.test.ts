import { beforeEach, describe, expect, it } from 'vitest';
import { LocalLeaderboard, raceOf, type RankEntry } from '@kit/core/leaderboard';
import { MemoryStorage, setStorage } from '@kit/core/storage';
import { dayKey } from '@kit/core/time';

/**
 * Two races on one board store: the ordinary run and the day's Daily Dive.
 *
 * The owner's two calls (STATUS #30, #31): every style ranks, labelled, and
 * the Daily Dive ranks on its own board. What has to hold is that the two
 * races never mix — a dive row must never appear among ordinary runs and an
 * ordinary run must never appear on the dive board — and that a player's dive
 * and the same player's best run on the same day are two rows, not one
 * overwriting the other.
 */

let lb: LocalLeaderboard;
const today = dayKey();

const entry = (id: string, metres: number, extra: Partial<RankEntry> = {}): RankEntry => ({
  playerId: id,
  name: id,
  country: 'TH',
  skin: 'basic',
  score: metres,
  day: today,
  ...extra,
});

beforeEach(() => {
  setStorage(new MemoryStorage());
  lb = new LocalLeaderboard();
});

describe('two races', () => {
  it('reads a row with no race as an ordinary run, so older rows still rank', () => {
    expect(raceOf({})).toBe('run');
    expect(raceOf({ race: 'dive' })).toBe('dive');
  });

  it('keeps the dive off every other board, and every other board off the dive', async () => {
    await lb.submit(entry('a', 900, { race: 'dive' }));
    await lb.submit(entry('b', 700));
    await lb.submit(entry('c', 500, { race: 'run' }));
    const ids = async (board: 'allTime' | 'daily' | 'weekly' | 'country' | 'dive') =>
      (await lb.top(board, 10, 'TH')).map((r) => r.playerId);
    expect(await ids('dive')).toEqual(['a']);
    for (const board of ['allTime', 'daily', 'weekly', 'country'] as const) {
      expect(await ids(board), board).toEqual(['b', 'c']);
    }
    expect(await lb.rankOf('a', 'dive')).toBe(1);
    expect(await lb.rankOf('a', 'allTime')).toBe(-1);
    expect(await lb.rankOf('b', 'dive')).toBe(-1);
  });

  it('lets a player hold a dive and an ordinary run on the same day', async () => {
    await lb.submit(entry('a', 1200));
    await lb.submit(entry('a', 800, { race: 'dive' }));
    expect((await lb.top('daily')).map((r) => r.score)).toEqual([1200]);
    expect((await lb.top('dive')).map((r) => r.score)).toEqual([800]);
    // And a better run the same day still replaces, within its own race.
    await lb.submit(entry('a', 1500));
    await lb.submit(entry('a', 600, { race: 'dive' }));
    expect((await lb.top('daily')).map((r) => r.score)).toEqual([1500]);
    expect((await lb.top('dive')).map((r) => r.score), 'a worse dive does not replace').toEqual([800]);
  });

  it('is a board of today only, like the daily one', async () => {
    await lb.submit(entry('old', 3000, { race: 'dive', day: '20200101' }));
    await lb.submit(entry('now', 100, { race: 'dive' }));
    expect((await lb.top('dive')).map((r) => r.playerId)).toEqual(['now']);
  });

  it('carries the rules a run was played under', async () => {
    await lb.submit(entry('f', 2000, { style: 'floater' }));
    await lb.submit(entry('s', 1900));
    const rows = await lb.top('allTime');
    expect(rows.map((r) => [r.playerId, r.style ?? 'standard'])).toEqual([['f', 'floater'], ['s', 'standard']]);
  });
});
