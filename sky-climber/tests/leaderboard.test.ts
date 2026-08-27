import { beforeEach, describe, expect, it } from 'vitest';
import { LocalLeaderboard, weekKey, type RankEntry } from '@/systems/leaderboard';
import { MemoryStorage, setStorage } from '@/systems/storage';
import { bangkokDayKey } from '@/sim/rng';

let lb: LocalLeaderboard;
const today = bangkokDayKey();

const entry = (id: string, metres: number, day = today): RankEntry => ({
  playerId: id,
  name: id,
  country: 'TH',
  skin: 'puy',
  metres,
  day,
});

beforeEach(() => {
  setStorage(new MemoryStorage());
  lb = new LocalLeaderboard();
});

describe('week keys', () => {
  it('groups a Monday-to-Sunday span under one key', () => {
    // 2026-01-05 is a Monday.
    expect(weekKey('20260105')).toBe('20260105');
    expect(weekKey('20260111')).toBe('20260105');
    expect(weekKey('20260112')).toBe('20260112');
  });
});

describe('submission', () => {
  it('sorts descending by height', async () => {
    await lb.submit(entry('a', 100));
    await lb.submit(entry('b', 300));
    await lb.submit(entry('c', 200));
    expect((await lb.top('allTime')).map((r) => r.playerId)).toEqual(['b', 'c', 'a']);
  });

  it('keeps only a player best per day rather than every attempt', async () => {
    await lb.submit(entry('a', 100));
    await lb.submit(entry('a', 250));
    await lb.submit(entry('a', 180));
    const rows = await lb.top('daily');
    expect(rows).toHaveLength(1);
    expect(rows[0].metres).toBe(250);
  });

  it('scopes the daily board to today', async () => {
    await lb.submit(entry('a', 500, '20200101'));
    await lb.submit(entry('b', 100));
    expect((await lb.top('daily')).map((r) => r.playerId)).toEqual(['b']);
    expect((await lb.top('allTime')).map((r) => r.playerId)).toEqual(['a', 'b']);
  });

  it('keeps one all-time row per player', async () => {
    await lb.submit(entry('a', 100, '20260101'));
    await lb.submit(entry('a', 400, '20260102'));
    const rows = await lb.top('allTime');
    expect(rows.filter((r) => r.playerId === 'a')).toHaveLength(1);
    expect(rows[0].metres).toBe(400);
  });
});

describe('rank lookup', () => {
  it('returns a 1-based position and -1 when absent', async () => {
    await lb.submit(entry('a', 100));
    await lb.submit(entry('b', 300));
    expect(await lb.rankOf('b', 'allTime')).toBe(1);
    expect(await lb.rankOf('a', 'allTime')).toBe(2);
    expect(await lb.rankOf('nobody', 'allTime')).toBe(-1);
  });
});

describe('demo seeding', () => {
  it('marks demo rows and never seeds twice', async () => {
    await lb.seedDemo();
    const first = (await lb.top('allTime', 100)).length;
    await lb.seedDemo();
    expect((await lb.top('allTime', 100)).length).toBe(first);
    expect((await lb.top('allTime', 100)).every((r) => r.demo)).toBe(true);
  });

  it('lets a real player outrank the demo rows', async () => {
    await lb.seedDemo();
    await lb.submit(entry('me', 9999));
    expect((await lb.top('allTime'))[0].playerId).toBe('me');
  });
});
