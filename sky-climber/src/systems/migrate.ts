import { getStorage } from '@kit/core/storage';

/**
 * One-time upgrades of data written by an older build of this game.
 *
 * The arcade-kit split renamed and moved a few stored fields. The kit is
 * deliberately strict about data it cannot use — a board row with no usable
 * score is dropped rather than ranked as `NaN` — so anything worth keeping has
 * to be converted BEFORE the kit reads it. That conversion is this game's
 * history, not the kit's business, which is why it lives here.
 *
 * Everything below is idempotent: it detects the old shape, rewrites it, and
 * does nothing on every later boot.
 */

const LB_KEY = 'skyclimber.leaderboard.v1';
const QUEUE_KEY = 'skyclimber.rankQueue.v1';

/** Pre-split board rows called the score `metres`. */
interface LegacyRow {
  score?: number;
  metres?: number;
}

function renameMetresToScore(key: string): void {
  try {
    const raw = getStorage().get(key);
    if (!raw) return;
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows)) return;
    let changed = false;
    for (const row of rows as LegacyRow[]) {
      if (!row || typeof row !== 'object') continue;
      if (typeof row.score === 'number') continue;
      if (typeof row.metres !== 'number') continue;
      row.score = row.metres;
      delete row.metres;
      changed = true;
    }
    if (changed) getStorage().set(key, JSON.stringify(rows));
  } catch {
    /* unreadable stored data: the kit drops what it cannot rank, which is fine */
  }
}

/**
 * Run before anything reads stored data — that means before the leaderboard
 * provider is constructed, not merely before the ranking screen is opened.
 */
export function runMigrations(): void {
  renameMetresToScore(LB_KEY);
  renameMetresToScore(QUEUE_KEY);
}
