/**
 * Level mode (โหมดด่าน) — GDD addendum, Phase 1.
 *
 * Level mode and Infinity mode share the exact same simulation; a stage is just
 * a bounded run with a fixed seed, a target height and star conditions. That
 * keeps one physics implementation and one renderer for both modes, so adding
 * stages later is a data change, never an engine change.
 */

export interface StageDef {
  id: number;
  /** Fixed seed so every player gets the identical layout. */
  seed: number;
  /** Height in metres that ends the stage successfully. */
  goalM: number;
  /** Star 2: finish within this many seconds. */
  parSeconds: number;
  /** Star 3: finish having collected at least this many coins. */
  coinTarget: number;
  /** Hearts the player starts the stage with. */
  hearts: number;
  /** Difficulty offset in metres fed to LevelGen, letting later stages start hard. */
  diffOffsetM: number;
  /** Lava speed multiplier for this stage; 1 = the Infinity-mode curve. */
  lavaMult: number;
}

/** World 1 — 12 stages. Later worlds are added as new arrays, no engine change. */
export const STAGES: StageDef[] = [
  { id: 1, seed: 1001, goalM: 40, parSeconds: 45, coinTarget: 5, hearts: 3, diffOffsetM: 0, lavaMult: 0.7 },
  { id: 2, seed: 1002, goalM: 60, parSeconds: 55, coinTarget: 8, hearts: 3, diffOffsetM: 0, lavaMult: 0.8 },
  { id: 3, seed: 1003, goalM: 80, parSeconds: 65, coinTarget: 10, hearts: 3, diffOffsetM: 20, lavaMult: 0.85 },
  { id: 4, seed: 1004, goalM: 100, parSeconds: 75, coinTarget: 14, hearts: 3, diffOffsetM: 40, lavaMult: 0.9 },
  { id: 5, seed: 1005, goalM: 130, parSeconds: 90, coinTarget: 18, hearts: 3, diffOffsetM: 60, lavaMult: 0.95 },
  { id: 6, seed: 1006, goalM: 160, parSeconds: 105, coinTarget: 22, hearts: 3, diffOffsetM: 80, lavaMult: 1 },
  { id: 7, seed: 1007, goalM: 190, parSeconds: 120, coinTarget: 26, hearts: 3, diffOffsetM: 100, lavaMult: 1 },
  { id: 8, seed: 1008, goalM: 220, parSeconds: 135, coinTarget: 30, hearts: 3, diffOffsetM: 120, lavaMult: 1.05 },
  { id: 9, seed: 1009, goalM: 260, parSeconds: 150, coinTarget: 34, hearts: 3, diffOffsetM: 150, lavaMult: 1.1 },
  { id: 10, seed: 1010, goalM: 300, parSeconds: 165, coinTarget: 38, hearts: 3, diffOffsetM: 180, lavaMult: 1.15 },
  { id: 11, seed: 1011, goalM: 350, parSeconds: 185, coinTarget: 44, hearts: 2, diffOffsetM: 210, lavaMult: 1.2 },
  { id: 12, seed: 1012, goalM: 420, parSeconds: 210, coinTarget: 50, hearts: 2, diffOffsetM: 240, lavaMult: 1.25 },
];

export function stageById(id: number): StageDef | undefined {
  return STAGES.find((s) => s.id === id);
}

/** Stars earned for a finished stage attempt. 0 means the stage was not cleared. */
export function starsFor(stage: StageDef, cleared: boolean, seconds: number, coins: number): number {
  if (!cleared) return 0;
  let stars = 1;
  if (seconds <= stage.parSeconds) stars++;
  if (coins >= stage.coinTarget) stars++;
  return stars;
}
