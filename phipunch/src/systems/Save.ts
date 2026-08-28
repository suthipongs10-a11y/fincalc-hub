/**
 * What survives closing the app.
 *
 * Deliberately tiny and deliberately forgiving: every read is wrapped, because
 * a browser in private mode throws on `localStorage` rather than returning
 * null, and a game that will not start because it could not read a high score
 * is a worse game than one that forgets it.
 */
export interface SaveData {
  /** Lifetime ghosts downed — several mounts and characters unlock off this. */
  kills: number;
  bestCombo: number;
  bestScore: number;
  /** Highest story stage cleared. */
  stage: number;
  /** Stars per stage, indexed by stage number. */
  stars: Record<number, number>;
  characterKey: string;
  mountKey: string;
  muted: boolean;
}

const KEY = 'phipunch.save.v1';

const EMPTY: SaveData = {
  kills: 0,
  bestCombo: 0,
  bestScore: 0,
  stage: 0,
  stars: {},
  characterKey: 'boxer',
  mountKey: 'buffalo',
  muted: false,
};

export function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    // Spread over the defaults so a save written by an older build, missing
    // whatever was added since, still loads instead of producing undefineds.
    return { ...EMPTY, ...(JSON.parse(raw) as Partial<SaveData>) };
  } catch {
    return { ...EMPTY };
  }
}

export function save(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* nothing to do: the run still counts, it just will not be remembered */
  }
}
