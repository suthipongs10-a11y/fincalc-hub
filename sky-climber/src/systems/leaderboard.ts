import { META } from '@/config/tuning';
import { bangkokDayKey } from '@/sim/rng';
import { getStorage } from '@/systems/storage';

/**
 * Ranking, behind a provider interface.
 *
 * Phase 1 ships `LocalLeaderboard` so the whole UI — the character chip, the
 * country flag, the "your rank" row — is real and testable offline. Phase 4
 * adds `SupabaseLeaderboard` implementing the same interface; no screen changes.
 */

export type Board = 'allTime' | 'weekly' | 'daily' | 'country' | 'friends';

export interface RankEntry {
  playerId: string;
  name: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  /** Skin id, so the ranking shows the character the player actually uses. */
  skin: string;
  metres: number;
  /** Bangkok day key of the run. */
  day: string;
  /** Marks rows generated locally to demonstrate the UI, not real players. */
  demo?: boolean;
}

export interface LeaderboardProvider {
  submit(entry: RankEntry): Promise<void>;
  /** `country` scopes the 'country' board; ignored by the other boards. */
  top(board: Board, limit?: number, country?: string): Promise<RankEntry[]>;
  rankOf(playerId: string, board: Board, country?: string): Promise<number>;
  /** True when scores reach a server; false for the offline stand-in. */
  readonly online: boolean;
}

const LB_KEY = 'skyclimber.leaderboard.v1';

/** ISO week key, so the weekly board rolls over on Monday. */
export function weekKey(day: string): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(4, 6));
  const d = Number(day.slice(6, 8));
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - dow);
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
}

export class LocalLeaderboard implements LeaderboardProvider {
  readonly online = false;

  private read(): RankEntry[] {
    try {
      const raw = getStorage().get(LB_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? (parsed as RankEntry[]) : [];
    } catch {
      return [];
    }
  }

  private write(rows: RankEntry[]): void {
    getStorage().set(LB_KEY, JSON.stringify(rows.slice(0, 500)));
  }

  async submit(entry: RankEntry): Promise<void> {
    const rows = this.read();
    // Keep one row per player per day so the daily board cannot be spammed.
    const i = rows.findIndex((r) => r.playerId === entry.playerId && r.day === entry.day);
    if (i >= 0) {
      if (entry.metres > rows[i].metres) rows[i] = entry;
    } else {
      rows.push(entry);
    }
    this.write(rows.sort((a, b) => b.metres - a.metres));
  }

  async top(board: Board, limit: number = META.rankPageSize, country?: string): Promise<RankEntry[]> {
    return this.filter(board, country).slice(0, limit);
  }

  async rankOf(playerId: string, board: Board, country?: string): Promise<number> {
    const rows = this.filter(board, country);
    const i = rows.findIndex((r) => r.playerId === playerId);
    return i < 0 ? -1 : i + 1;
  }

  private filter(board: Board, country?: string): RankEntry[] {
    const today = bangkokDayKey();
    const rows = this.read();
    const scoped =
      board === 'daily'
        ? rows.filter((r) => r.day === today)
        : board === 'weekly'
          ? rows.filter((r) => weekKey(r.day) === weekKey(today))
          : board === 'country'
            ? rows.filter((r) => r.country === (country ?? ''))
            : rows;
    // All-time and country keep only each player's best; dated boards already do.
    if (board === 'daily' || board === 'weekly') {
      return scoped.sort((a, b) => b.metres - a.metres);
    }
    const best = new Map<string, RankEntry>();
    for (const r of scoped) {
      const cur = best.get(r.playerId);
      if (!cur || r.metres > cur.metres) best.set(r.playerId, r);
    }
    return [...best.values()].sort((a, b) => b.metres - a.metres);
  }

  /** Fill an empty board with clearly-labelled demo rows so the UI is legible. */
  async seedDemo(): Promise<void> {
    if (this.read().some((r) => r.demo)) return;
    const today = bangkokDayKey();
    const demo: Array<[string, string, string, number]> = [
      ['ปีนเก่ง', 'TH', 'puy', 612],
      ['Nok', 'TH', 'hornbill', 548],
      ['Kenji', 'JP', 'gecko', 505],
      ['Minh', 'VN', 'puy', 471],
      ['Sara', 'US', 'bat', 430],
      ['ต้นกล้า', 'TH', 'puy', 388],
      ['Lena', 'DE', 'squirrel', 341],
      ['Budi', 'ID', 'puy', 296],
      ['Ana', 'BR', 'gecko', 252],
      ['Ali', 'MY', 'puy', 214],
    ];
    const rows = this.read();
    demo.forEach(([name, country, skin, metres], i) => {
      rows.push({ playerId: `demo-${i}`, name, country, skin, metres, day: today, demo: true });
    });
    this.write(rows.sort((a, b) => b.metres - a.metres));
  }
}

/**
 * Filter a page of rows down to the player and their friends. Done here rather
 * than in each provider because friendship is local until Phase 5 gives it a
 * server, and both providers should behave identically.
 */
export function friendsOnly(rows: RankEntry[], selfId: string, isFriend: (id: string) => boolean): RankEntry[] {
  return rows.filter((r) => r.playerId === selfId || isFriend(r.playerId));
}

let provider: LeaderboardProvider = new LocalLeaderboard();

export function getLeaderboard(): LeaderboardProvider {
  return provider;
}

/** Swap in the Supabase provider when the backend lands (Phase 4). */
export function setLeaderboard(p: LeaderboardProvider): void {
  provider = p;
}
