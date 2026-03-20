/**
 * Difficulty curve: scalar that rises with stage index and time within a stage.
 *
 * difficulty = base + stageIndex * multiplier + stageElapsedSec * factor
 *
 * Tuned so early stages stay gentle (small multipliers) and stage steps are small
 * (no big jumps when advancing). `stageIndex` is 0-based (stage 1 → 0).
 */

export const DIFF_BASE = 0.045
/** Per-stage increment; small steps avoid spikes when advancing stages. */
export const DIFF_STAGE_MULT = 0.042
/** Per second within the current stage — gradual ramp during a stage. */
export const DIFF_TIME_FACTOR = 0.0034

/** Scroll speed at minimum difficulty (px/s). */
export const BASE_SPEED_MIN = 158
/** Scroll speed at maximum difficulty (px/s). */
export const BASE_SPEED_MAX = 398

/** @param {number} x */
function clamp01(x) {
  return Math.max(0, Math.min(1, x))
}

/** @param {number} t */
function smoothstep01(t) {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}

/**
 * @param {number} stageIndex 0-based
 * @param {number} stageElapsedSec time since this stage started
 */
export function computeDifficulty(stageIndex, stageElapsedSec) {
  return DIFF_BASE + stageIndex * DIFF_STAGE_MULT + stageElapsedSec * DIFF_TIME_FACTOR
}

/**
 * @param {number} a
 * @param {number} b
 * @param {number} t 0–1
 */
function lerp(a, b, t) {
  return a + (b - a) * t
}

/**
 * Map scalar difficulty to base scroll speed, spawn cadence, and minimum gap between obstacles.
 * Uses smoothstep on normalized difficulty so outputs change smoothly (no sudden spikes).
 *
 * @param {number} d difficulty from {@link computeDifficulty}
 * @returns {{ baseSpeed: number; spawnInterval: number; gapPx: number }}
 */
export function difficultyParams(d) {
  const t = smoothstep01(d / 2.15)
  return {
    baseSpeed: lerp(BASE_SPEED_MIN, BASE_SPEED_MAX, t),
    spawnInterval: lerp(2.42, 0.92, t),
    /** Wider minimum gap at high difficulty so chained jumps clear the next obstacle (e.g. 🧱). */
    gapPx: lerp(268, 108, t),
  }
}
