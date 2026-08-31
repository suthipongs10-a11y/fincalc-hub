/**
 * What is actually IN the shaft, by depth.
 *
 * The owner at 2,428 m, on a screenshot of an almost empty shaft: "ยิ่งลึกยิ่ง
 * เล่นง่าย ช่วยเพิ่มจำนวนมอน เพิ่มระเบิด ให้ยิ่งลึกยิ่งยากขึ้น เพราะมีบัฟเยอะขึ้นครับ
 * มันเลยง่ายเกินไป".
 *
 * `difficultyAt` is `clamp(metres / DIFF_OVER_M, 0, 1)` and `DIFF_OVER_M` is
 * 200, so every generator roll that ramps with difficulty has been at its
 * maximum since 200 m. This counts what that means on the floor, so a change
 * can be measured rather than asserted.
 *
 * Run: npm run density
 */
import { LevelGen } from '@/core/LevelGen';
import { Rng } from '@/core/Rng';
import { T } from '@/config/tuning';
import { BEDROCK, BIGROCK, EMPTY, GEM, TNT } from '@/config/materials';
import { difficultyAt } from '@/core/LevelGen';

const SEEDS = 24;
const BANDS = [100, 400, 800, 1200, 1800, 2400, 3000, 3600];
/** Layers sampled per band. */
const PER_BAND = 40;

interface Tally {
  layers: number;
  enemies: number;
  tnt: number;
  bigrock: number;
  gem: number;
  solid: number;
  cells: number;
}

const empty = (): Tally => ({ layers: 0, enemies: 0, tnt: 0, bigrock: 0, gem: 0, solid: 0, cells: 0 });

const bands = BANDS.map(empty);

for (let s = 0; s < SEEDS; s++) {
  // A fresh generator per band: `LevelGen` carries cluster state forward, so
  // asking one instance for layer 900 after layer 30 is not the same world a
  // run at 900 would have. Generating from zero each time is slower and right.
  BANDS.forEach((metres, bi) => {
    const gen = new LevelGen(new Rng(1000 + s * 97 + bi));
    const firstLayer = Math.floor((metres * T.PX_PER_M) / T.TILE / T.GEN.rowsPerLayer);
    const t = bands[bi];
    for (let L = 0; L <= firstLayer + PER_BAND; L++) {
      const built = gen.layer(L);
      if (L < firstLayer) continue;
      t.layers++;
      t.enemies += built.spawns.length;
      for (const row of built.rows) {
        for (const cell of row) {
          t.cells++;
          if (cell === TNT) t.tnt++;
          if (cell === BIGROCK) t.bigrock++;
          if (cell === GEM) t.gem++;
          if (cell !== EMPTY && cell !== BEDROCK) t.solid++;
        }
      }
    }
  });
}

const bar = (v: number, scale: number): string => '#'.repeat(Math.round(v * scale));

console.log(`${SEEDS} seeds, ${PER_BAND} layers per band\n`);
console.log('  depth   difficulty   enemies/layer   TNT/layer   big rock/layer');
BANDS.forEach((metres, i) => {
  const t = bands[i];
  const row = (metres * T.PX_PER_M) / T.TILE;
  const diff = difficultyAt(row);
  const e = t.enemies / t.layers;
  const tnt = t.tnt / t.layers;
  const big = t.bigrock / t.layers;
  console.log(
    `  ${String(metres).padStart(5)} m ` +
    `${diff.toFixed(2).padStart(11)} ` +
    `${e.toFixed(2).padStart(13)} ${bar(e, 6)}` +
    `\n              ` +
    `${' '.repeat(11)} ${tnt.toFixed(2).padStart(13)} TNT  ${big.toFixed(2)} big rock`
  );
});
