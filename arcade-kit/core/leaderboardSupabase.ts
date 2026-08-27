import { KIT } from '@kit/core/config';
import { dayKey, weekKey } from '@kit/core/time';
import { getStorage } from '@kit/core/storage';
import type { Board, LeaderboardProvider, RankEntry } from '@kit/core/leaderboard';

/**
 * Supabase-backed ranking.
 *
 * Talks to PostgREST with plain `fetch` rather than `@supabase/supabase-js`,
 * because it avoids a dependency for what is two REST calls, and the two
 * endpoints we need are ordinary HTTP. Schema and RLS policies are in
 * docs/SUPABASE.md.
 *
 * Submission is fire-and-forget with a durable retry queue: a lost connection
 * must never stall the results screen, and a score earned offline must not
 * vanish. Reads fall back to whatever the caller decides on error - RankScene
 * shows the local board rather than an empty screen.
 */

/** Per-game, like the local board's key. */
const queueKey = (): string => `${KIT.gameId}.rankQueue.v1`;
const TABLE = 'scores';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/** Reads Vite env. Returns null when the project has not been configured yet. */
export function supabaseConfigFromEnv(): SupabaseConfig | null {
  const env = import.meta.env as Record<string, string | undefined>;
  const url = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url: url.replace(/\/$/, ''), anonKey };
}

interface Row {
  player_id: string;
  name: string;
  country: string;
  skin: string;
  score: number;
  day: string;
  week: string;
}

const toEntry = (r: Row): RankEntry => ({
  playerId: r.player_id,
  name: r.name,
  country: r.country,
  skin: r.skin,
  score: r.score,
  day: r.day,
});

export class SupabaseLeaderboard implements LeaderboardProvider {
  readonly online = true;

  constructor(private cfg: SupabaseConfig) {}

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: this.cfg.anonKey,
      Authorization: `Bearer ${this.cfg.anonKey}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  async submit(entry: RankEntry): Promise<void> {
    this.enqueue(entry);
    await this.flush();
  }

  /** Push every queued score. Anything that fails stays queued for next time. */
  async flush(): Promise<void> {
    const queue = this.readQueue();
    if (queue.length === 0) return;
    const remaining: RankEntry[] = [];
    for (const entry of queue) {
      const ok = await this.push(entry);
      if (!ok) remaining.push(entry);
    }
    this.writeQueue(remaining);
  }

  private async push(entry: RankEntry): Promise<boolean> {
    const row: Row = {
      player_id: entry.playerId,
      name: entry.name.slice(0, 12),
      country: entry.country,
      skin: entry.skin,
      score: Math.floor(entry.score),
      day: entry.day,
      week: weekKey(entry.day),
    };
    try {
      const res = await fetch(`${this.cfg.url}/rest/v1/${TABLE}`, {
        method: 'POST',
        // One row per player per day; a better run replaces the old one.
        headers: this.headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(row),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async top(board: Board, limit: number = KIT.rankPageSize, country?: string): Promise<RankEntry[]> {
    const params = new URLSearchParams({
      select: 'player_id,name,country,skin,score,day,week',
      order: 'score.desc',
      limit: String(limit),
    });
    const today = dayKey();
    if (board === 'daily') params.set('day', `eq.${today}`);
    if (board === 'weekly') params.set('week', `eq.${weekKey(today)}`);
    if (board === 'country') params.set('country', `eq.${country ?? ''}`);

    try {
      const res = await fetch(`${this.cfg.url}/rest/v1/${TABLE}?${params}`, {
        headers: this.headers(),
      });
      if (!res.ok) return [];
      const rows = (await res.json()) as Row[];
      const entries = rows.map(toEntry);
      // All-time and country span many days, so collapse to each player's best.
      if (board === 'daily' || board === 'weekly') return entries;
      const best = new Map<string, RankEntry>();
      for (const e of entries) {
        const cur = best.get(e.playerId);
        if (!cur || e.score > cur.score) best.set(e.playerId, e);
      }
      return [...best.values()].sort((a, b) => b.score - a.score);
    } catch {
      return [];
    }
  }

  async rankOf(playerId: string, board: Board, country?: string): Promise<number> {
    // Ranking beyond the fetched page needs a count query; the visible page is
    // enough for now and one round trip cheaper.
    const rows = await this.top(board, KIT.rankPageSize, country);
    const i = rows.findIndex((r) => r.playerId === playerId);
    return i < 0 ? -1 : i + 1;
  }

  // -- offline queue --------------------------------------------------------

  private readQueue(): RankEntry[] {
    try {
      const raw = getStorage().get(queueKey());
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? (parsed as RankEntry[]) : [];
    } catch {
      return [];
    }
  }

  private writeQueue(rows: RankEntry[]): void {
    // Cap the queue: a player offline for a month should not carry a thousand
    // stale rows, and only their best few matter anyway.
    const trimmed = rows.slice(-25);
    getStorage().set(queueKey(), JSON.stringify(trimmed));
  }

  private enqueue(entry: RankEntry): void {
    const queue = this.readQueue();
    const i = queue.findIndex((q) => q.playerId === entry.playerId && q.day === entry.day);
    if (i >= 0) {
      if (entry.score > queue[i].score) queue[i] = entry;
    } else {
      queue.push(entry);
    }
    this.writeQueue(queue);
  }

  /** Queue depth, for tests and a future "syncing…" indicator. */
  get pending(): number {
    return this.readQueue().length;
  }
}
