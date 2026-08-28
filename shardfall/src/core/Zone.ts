import { T, BOSS } from '@/config/tuning';
import { bossForZone } from '@/config/bosses';

/**
 * Zones, and the rest rooms between them.
 *
 * CLAUDE.md section 1: the endless dive is cut into zones of about 120 m with
 * a rest room between each. GDD section 2 says what a rest room is for — the
 * water stops, nothing can reach you, there is a shop and a choice of upgrade.
 * It is the only pause in the game, and having one is what lets the rest of it
 * be relentless.
 *
 * A zone is exactly one biome (`T.ZONE_M`), and a test holds those two numbers
 * together: if they drifted the shop would land mid-biome.
 *
 * Everything here is a pure function of the layer index, so the rest rooms sit
 * in the same places for everyone on a given seed. That matters more than it
 * looks: an upgrade that moved them would make the level depend on how the run
 * was played, and the Daily Dive would stop meaning anything.
 */

const PER_LAYER = T.GEN.rowsPerLayer;

/** Depth in metres of a layer's floor row. */
export function layerDepthM(layer: number): number {
  return ((layer * PER_LAYER + PER_LAYER - 1) * T.TILE) / T.PX_PER_M;
}

export function zoneAtM(metres: number): number {
  return Math.max(0, Math.floor(metres / T.ZONE_M));
}

export function zoneOfLayer(layer: number): number {
  return zoneAtM(layerDepthM(layer));
}

/**
 * Is this the layer that opens a new zone?
 *
 * The first layer whose floor has crossed into the next zone. A zone is 12.5
 * layers deep, so this cannot be a simple modulo — asking which side of the
 * boundary each layer falls on is what makes a fractional zone length work.
 */
export function isRestLayer(layer: number): boolean {
  if (layer <= 0) return false;
  return zoneOfLayer(layer) > zoneOfLayer(layer - 1);
}

/**
 * Is this layer inside a boss arena?
 *
 * The last stretch of the zones that have a boss. The generator opens these
 * out — a fight against something that follows you needs somewhere to fall,
 * and a boss threading between shelves is a boss the player never sees.
 */
export function isBossLayer(layer: number): boolean {
  const zone = zoneOfLayer(layer);
  if (!bossForZone(zone)) return false;
  const untilRest = (zone + 1) * T.ZONE_M - layerDepthM(layer);
  return untilRest >= 0 && untilRest <= BOSS.bandM;
}

/** Metres remaining until the next rest room, from a depth. */
export function toNextRestM(metres: number): number {
  return (zoneAtM(metres) + 1) * T.ZONE_M - metres;
}
