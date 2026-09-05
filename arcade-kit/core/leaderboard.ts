import { KIT } from '@kit/core/config';
import { dayKey, weekKey } from '@kit/core/time';
import { getStorage } from '@kit/core/storage';

/**
 * Ranking, behind a provider interface.
 *
 * Phase 1 ships `LocalLeaderboard` so the whole UI — the character chip, the
 * country flag, the "your rank" row — is real and testable offline. Phase 4
 * adds `SupabaseLeaderboard` implementing the same interface; no screen changes.
 */

/**
 * `dive` is the day's fixed-seed race — every player on the same shaft — and
 * only rows submitted with `race: 'dive'` land on it. Every other board is the
 * ordinary runs; a dive is never mixed into them, and they are never mixed
 * into the dive.
 */
export type Board = 'allTime' | 'weekly' | 'daily' | 'country' | 'friends' | 'dive';

/** Which race a row was in. Absent means an ordinary run: older rows have none. */
export type Race = 'run' | 'dive';

export const raceOf = (r: { race?: Race }): Race => r.race ?? 'run';

export interface RankEntry {
  playerId: string;
  name: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  /** Avatar/skin id, so the ranking shows the character the player uses. */
  skin: string;
  score: number;
  /** Day key of the run, in the kit's configured zone. */
  day: string;
  /** Ordinary run or the day's dive. Optional so older rows and games that do not race still parse. */
  race?: Race;
  /** The rule set the run was played under, for the label. The game decides the vocabulary. */
  style?: string;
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

/** Per-game so two kit games on one origin keep separate boards. */
const lbKey = (): string => `${KIT.gameId}.leaderboard.v1`;

export { weekKey };

/**
 * Drop rows that cannot be ranked.
 *
 * Stored board data outlives the code that wrote it — an older build, a renamed
 * field, a half-written entry — and a row whose score is not a number poisons
 * every sort and prints `NaN` on the ranking screen. Losing one row is always
 * better than that, so anything unusable is dropped here rather than defended
 * against at each of the six places that read a score.
 */
export function sanitiseRows(parsed: unknown): RankEntry[] {
  if (!Array.isArray(parsed)) return [];
  return (parsed as RankEntry[]).filter(
    (r) => !!r && typeof r.playerId === 'string' && Number.isFinite(r.score)
  );
}

export class LocalLeaderboard implements LeaderboardProvider {
  readonly online = false;

  private read(): RankEntry[] {
    try {
      const raw = getStorage().get(lbKey());
      return sanitiseRows(raw ? JSON.parse(raw) : null);
    } catch {
      return [];
    }
  }

  private write(rows: RankEntry[]): void {
    getStorage().set(lbKey(), JSON.stringify(rows.slice(0, 500)));
  }

  async submit(entry: RankEntry): Promise<void> {
    const rows = this.read();
    // Keep one row per player per day PER RACE so the daily board cannot be
    // spammed — and so a day's dive and the same day's best ordinary run are
    // two rows, not one overwriting the other.
    const i = rows.findIndex(
      (r) => r.playerId === entry.playerId && r.day === entry.day && raceOf(r) === raceOf(entry)
    );
    if (i >= 0) {
      if (entry.score > rows[i].score) rows[i] = entry;
    } else {
      rows.push(entry);
    }
    this.write(rows.sort((a, b) => b.score - a.score));
  }

  async top(board: Board, limit: number = KIT.rankPageSize, country?: string): Promise<RankEntry[]> {
    return this.filter(board, country).slice(0, limit);
  }

  async rankOf(playerId: string, board: Board, country?: string): Promise<number> {
    const rows = this.filter(board, country);
    const i = rows.findIndex((r) => r.playerId === playerId);
    return i < 0 ? -1 : i + 1;
  }

  private filter(board: Board, country?: string): RankEntry[] {
    const today = dayKey();
    // The dive is its own race and nothing else's: a dive row never ranks
    // among ordinary runs, and an ordinary run never ranks among dives.
    const rows = this.read().filter((r) => (raceOf(r) === 'dive') === (board === 'dive'));
    const scoped =
      board === 'daily' || board === 'dive'
        ? rows.filter((r) => r.day === today)
        : board === 'weekly'
          ? rows.filter((r) => weekKey(r.day) === weekKey(today))
          : board === 'country'
            ? rows.filter((r) => r.country === (country ?? ''))
            : rows;
    // All-time and country keep only each player's best; dated boards already do.
    if (board === 'daily' || board === 'weekly' || board === 'dive') {
      return scoped.sort((a, b) => b.score - a.score);
    }
    const best = new Map<string, RankEntry>();
    for (const r of scoped) {
      const cur = best.get(r.playerId);
      if (!cur || r.score > cur.score) best.set(r.playerId, r);
    }
    return [...best.values()].sort((a, b) => b.score - a.score);
  }

  /** Fill an empty board with clearly-labelled demo rows so the UI is legible. */
  async seedDemo(): Promise<void> {
    if (this.read().some((r) => r.demo)) return;
    const today = dayKey();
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
    demo.forEach(([name, country, skin, score], i) => {
      rows.push({ playerId: `demo-${i}`, name, country, skin, score, day: today, demo: true });
    });
    this.write(rows.sort((a, b) => b.score - a.score));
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
