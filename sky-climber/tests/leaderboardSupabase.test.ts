import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseLeaderboard } from '@/systems/leaderboardSupabase';
import type { RankEntry } from '@/systems/leaderboard';
import { MemoryStorage, setStorage } from '@/systems/storage';
import { bangkokDayKey } from '@/sim/rng';

const cfg = { url: 'https://example.supabase.co', anonKey: 'anon-key' };

/** The mocks are declared with no parameters, so read their call args through here. */
function callArgs(mock: { mock: { calls: unknown[] } }, i: number): [string, RequestInit] {
  return mock.mock.calls[i] as [string, RequestInit];
}
const today = bangkokDayKey();

const entry = (id: string, metres: number, day = today): RankEntry => ({
  playerId: id, name: id, country: 'TH', skin: 'puy', metres, day,
});

let lb: SupabaseLeaderboard;
const realFetch = globalThis.fetch;

beforeEach(() => {
  setStorage(new MemoryStorage());
  lb = new SupabaseLeaderboard(cfg);
});

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

describe('submission', () => {
  it('posts the row and clears the queue on success', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 201 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await lb.submit(entry('a', 120));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = callArgs(fetchMock, 0);
    expect(url).toContain('/rest/v1/scores');
    expect(init.method).toBe('POST');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ player_id: 'a', metres: 120, day: today, country: 'TH' });
    expect(body.week).toMatch(/^\d{8}$/);
    expect(lb.pending).toBe(0);
  });

  it('keeps the score queued when the network fails', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;

    await lb.submit(entry('a', 200));
    expect(lb.pending).toBe(1);
  });

  it('keeps the score queued on a server error', async () => {
    globalThis.fetch = vi.fn(async () => new Response('nope', { status: 500 })) as unknown as typeof fetch;
    await lb.submit(entry('a', 200));
    expect(lb.pending).toBe(1);
  });

  it('flushes what was earned offline once the network returns', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await lb.submit(entry('a', 200));
    await lb.submit(entry('a', 250, '20260101'));
    expect(lb.pending).toBe(2);

    const ok = vi.fn(async () => new Response(null, { status: 201 }));
    globalThis.fetch = ok as unknown as typeof fetch;
    await lb.flush();
    expect(ok).toHaveBeenCalledTimes(2);
    expect(lb.pending).toBe(0);
  });

  it('keeps only the best queued score per player per day', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await lb.submit(entry('a', 100));
    await lb.submit(entry('a', 300));
    await lb.submit(entry('a', 200));
    expect(lb.pending).toBe(1);

    const ok = vi.fn(async () => new Response(null, { status: 201 }));
    globalThis.fetch = ok as unknown as typeof fetch;
    await lb.flush();
    const body = JSON.parse(String(callArgs(ok, 0)[1].body));
    expect(body.metres).toBe(300);
  });

  it('caps the queue so a long offline stretch cannot grow forever', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    for (let i = 0; i < 60; i++) await lb.submit(entry(`p${i}`, i, `2026010${i % 10}`));
    expect(lb.pending).toBeLessThanOrEqual(25);
  });
});

describe('reads', () => {
  const rows = [
    { player_id: 'a', name: 'A', country: 'TH', skin: 'puy', metres: 300, day: today, week: 'w' },
    { player_id: 'b', name: 'B', country: 'JP', skin: 'gecko', metres: 200, day: today, week: 'w' },
    { player_id: 'a', name: 'A', country: 'TH', skin: 'puy', metres: 100, day: '20260101', week: 'w' },
  ];

  it('scopes each board with the right query parameter', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(rows), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await lb.top('daily');
    await lb.top('weekly');
    await lb.top('country', 10, 'TH');
    await lb.top('allTime');

    const urls = fetchMock.mock.calls.map((_, i) => callArgs(fetchMock, i)[0]);
    expect(urls[0]).toContain(`day=eq.${today}`);
    expect(urls[1]).toContain('week=eq.');
    expect(urls[2]).toContain('country=eq.TH');
    expect(urls[3]).not.toContain('day=eq.');
  });

  it('collapses all-time to one row per player', async () => {
    globalThis.fetch = vi.fn(
      async () => new Response(JSON.stringify(rows), { status: 200 })
    ) as unknown as typeof fetch;
    const top = await lb.top('allTime');
    expect(top.filter((r) => r.playerId === 'a')).toHaveLength(1);
    expect(top[0].metres).toBe(300);
  });

  it('returns an empty board instead of throwing when the network is down', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await expect(lb.top('allTime')).resolves.toEqual([]);
    await expect(lb.rankOf('a', 'allTime')).resolves.toBe(-1);
  });

  it('sends the anon key on every request', async () => {
    const fetchMock = vi.fn(async () => new Response('[]', { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await lb.top('daily');
    const init = callArgs(fetchMock, 0)[1];
    expect((init.headers as Record<string, string>).apikey).toBe('anon-key');
  });
});
