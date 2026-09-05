import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KIT, configureKit } from '@kit/core/config';
import { SupabaseLeaderboard } from '@kit/core/leaderboardSupabase';
import { MemoryStorage, setStorage } from '@kit/core/storage';
import { dayKey } from '@kit/core/time';

/**
 * The online board and the `rankRaces` switch.
 *
 * Shardfall's table has `race` and `style`; another kit game's table may not.
 * A game that sends columns its table lacks has every score rejected and
 * queued forever, and a game that filters on a column it lacks has every board
 * read empty — so what is sent and asked must follow the flag, exactly.
 */

const realFetch = globalThis.fetch;
const realRaces = KIT.rankRaces;
let lb: SupabaseLeaderboard;
let calls: Array<{ url: string; init?: RequestInit }>;

beforeEach(() => {
  setStorage(new MemoryStorage());
  calls = [];
  globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(init?.method === 'POST' ? null : '[]', { status: init?.method === 'POST' ? 201 : 200 });
  }) as unknown as typeof fetch;
  lb = new SupabaseLeaderboard({ url: 'https://x.supabase.co', anonKey: 'k' });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  configureKit({ rankRaces: realRaces });
  vi.restoreAllMocks();
});

const entry = {
  playerId: 'p', name: 'p', country: 'TH', skin: 'basic', score: 1234, day: dayKey(),
};

describe('with races on (Shardfall)', () => {
  beforeEach(() => configureKit({ rankRaces: true }));

  it('sends race and style with every score', async () => {
    await lb.submit({ ...entry, race: 'dive', style: 'standard' });
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body.race).toBe('dive');
    expect(body.style).toBe('standard');
    await lb.submit({ ...entry, style: 'floater' });
    const plain = JSON.parse(String(calls[1].init?.body));
    expect(plain.race, 'no race given means an ordinary run').toBe('run');
    expect(plain.style).toBe('floater');
  });

  it('asks the dive board for dives and every other board for runs', async () => {
    await lb.top('dive');
    await lb.top('allTime');
    await lb.top('daily');
    const q = (i: number): URLSearchParams => new URL(calls[i].url).searchParams;
    expect(q(0).get('race')).toBe('eq.dive');
    expect(q(0).get('day')).toBe(`eq.${dayKey()}`);
    expect(q(1).get('race')).toBe('eq.run');
    expect(q(1).get('day')).toBeNull();
    expect(q(2).get('race')).toBe('eq.run');
    expect(q(0).get('select')).toContain('race,style');
  });
});

describe('with races off (a game whose table has no such columns)', () => {
  beforeEach(() => configureKit({ rankRaces: false }));

  it('never sends the columns, never filters on them, and has an empty dive board', async () => {
    await lb.submit({ ...entry, race: 'dive', style: 'floater' });
    const body = JSON.parse(String(calls[0].init?.body));
    expect('race' in body).toBe(false);
    expect('style' in body).toBe(false);
    await lb.top('allTime');
    expect(new URL(calls[1].url).searchParams.get('race')).toBeNull();
    expect(new URL(calls[1].url).searchParams.get('select')).not.toContain('race');
    expect(await lb.top('dive')).toEqual([]);
    expect(calls.length, 'the dive board did not even ask').toBe(2);
  });
});
