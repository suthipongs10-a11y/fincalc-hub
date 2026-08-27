import { loadSave, updateSave } from '@/systems/save';

/**
 * Ad wrapper. On the web every call is a no-op that resolves immediately, so
 * revive and ad-gated shop items are fully playable in a browser. Phase 6 swaps
 * the body of these two functions for `@capacitor-community/admob`; the cadence
 * rules below stay where they are because they are game design, not SDK glue.
 */

export interface AdsConfig {
  /** Show an interstitial every Nth finished run. */
  interstitialEvery: number;
  /** Never show one during a new player's first N runs. */
  graceRuns: number;
}

export const ADS: AdsConfig = { interstitialEvery: 3, graceRuns: 2 };

let lastWasRewarded = false;

export async function showRewarded(): Promise<boolean> {
  lastWasRewarded = true;
  updateSave((s) => {
    s.stats.adsWatched++;
  });
  return true;
}

/** Decide whether an interstitial is due, and consume the counter if so. */
export function shouldShowInterstitial(): boolean {
  let show = false;
  // A player who paid to remove ads never sees one again - including the run
  // counter side effects, which stay accurate for analytics either way.
  const noAds = loadSave().entitlements.noAds;
  updateSave((s) => {
    s.flags.runsFinished++;
    if (noAds) return;
    if (s.flags.runsFinished <= ADS.graceRuns) return;
    if (lastWasRewarded) {
      // Never stack an interstitial straight after a rewarded ad.
      lastWasRewarded = false;
      return;
    }
    s.flags.interstitialCounter++;
    if (s.flags.interstitialCounter >= ADS.interstitialEvery) {
      s.flags.interstitialCounter = 0;
      show = true;
    }
  });
  return show;
}

export async function showInterstitial(): Promise<void> {
  /* no-op on web */
}

/**
 * Rewarded ads stay available to everyone, including players who removed ads:
 * they are opt-in and give something back, so suppressing them would only take
 * value away from the person who paid.
 */
export function rewardedAvailable(): boolean {
  return true;
}
