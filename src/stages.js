/**
 * @typedef {object} StageConfig
 * @property {number} id
 * @property {string} name
 * @property {number} durationMs — stage completes after this many milliseconds
 * @property {number} gravity — vertical gravity (px/s²)
 * @property {number} jumpMultiplier — scales base jump velocity (↓ = heavier jumps on later stages)
 *
 * Base scroll speed, spawn rate, and obstacle gap come from `difficulty.js` (`baseSpeed` curve).
 * `game.js` adds a small per-stage speed bonus on top of the curve (see `STAGE_INDEX_SPEED_BONUS_PX`).
 */

/** @type {StageConfig[]} */
export const STAGES = [
  {
    id: 1,
    name: 'Warm Up',
    durationMs: 12000,
    gravity: 2350,
    jumpMultiplier: 1.22,
  },
  {
    id: 2,
    name: 'Pick Up',
    durationMs: 14000,
    gravity: 2480,
    jumpMultiplier: 1.14,
  },
  {
    id: 3,
    name: 'Rhythm',
    durationMs: 15000,
    gravity: 2620,
    jumpMultiplier: 1.08,
  },
  {
    id: 4,
    name: 'Tight',
    durationMs: 16000,
    gravity: 2760,
    jumpMultiplier: 1.04,
  },
  {
    id: 5,
    name: 'Final',
    durationMs: 18000,
    gravity: 2920,
    jumpMultiplier: 1.0,
  },
]

export const STAGE_COUNT = STAGES.length

export function getStage(index) {
  return STAGES[index] ?? null
}
