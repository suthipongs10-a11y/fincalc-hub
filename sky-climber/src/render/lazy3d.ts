import type Phaser from 'phaser';
import type { Renderer } from '@/render/Renderer';

/**
 * The 3D renderer, fetched only when someone actually turns it on.
 *
 * three.js is about 136 kB gzipped — roughly three times the whole rest of the
 * game's own code. Importing it statically would put that on every player's
 * first load to serve the ones who switched a setting on, so it lives behind a
 * dynamic import and the 2.5D download stays exactly what it was.
 *
 * The module is cached after the first load, so `get()` is synchronous from
 * then on and a run never waits mid-frame for a network fetch.
 */
type Ctor = new (scene: Phaser.Scene, playerColor?: number) => Renderer;

let cached: Ctor | null = null;
let inflight: Promise<Ctor> | null = null;

/** Start (or join) the fetch. Safe to call repeatedly. */
export function load3d(): Promise<Ctor> {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = import('@/render/r3d/Renderer3D')
      .then((m) => {
        cached = m.Renderer3D as unknown as Ctor;
        return cached;
      })
      .catch((err) => {
        // A failed chunk fetch must not cost the player their run: the caller
        // falls back to 2.5D, which needs nothing from the network.
        inflight = null;
        throw err;
      });
  }
  return inflight;
}

/** The class if it is already here, else null. Never triggers a fetch. */
export function get3d(): Ctor | null {
  return cached;
}
