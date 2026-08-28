/** Small helpers the core leans on. Kept here so no file grows its own copy. */

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Read a `[atZero, atOne]` pair from the tuning tables at a difficulty.
 * The prototype writes these inline as `0.10 + 0.18 * diff`; naming the two
 * endpoints instead makes the range visible without doing the arithmetic.
 */
export function ramp(pair: readonly [number, number] | readonly number[], diff: number): number {
  return lerp(pair[0], pair[1], diff);
}

/** Exponential smoothing that behaves the same at any step size the loop uses. */
export function approach(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * Math.min(1, dt * rate);
}
