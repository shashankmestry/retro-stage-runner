/**
 * Session adaptive difficulty: nudges a scalar offset toward an “almost winning” band.
 * Persists for the page lifetime (not localStorage).
 */

const FAILURE_WINDOW_MS = 55_000
/** Failures within the window → comfort (easier). */
const FAILS_FOR_COMFORT = 3
/** Subtracted from effective difficulty offset (negative = easier). */
const COMFORT_STEP = -0.052
/** Clearing multiple stages in one run → slightly harder. */
const STAGE_CLEAR_STEP = 0.016
/** Full run completed. */
const FULL_WIN_STEP = 0.034
const OFFSET_MIN = -0.12
const OFFSET_MAX = 0.07

/**
 * @returns {{
 *   recordGameOver: () => void
 *   recordStageClear: (winStreak: number) => void
 *   recordFullRunWin: () => void
 *   getDifficultyOffset: () => number
 * }}
 */
export function createAdaptiveDifficulty() {
  /** @type {number[]} */
  const failTimes = []
  let offset = 0

  function prune(now) {
    while (failTimes.length && now - failTimes[0] > FAILURE_WINDOW_MS) {
      failTimes.shift()
    }
  }

  return {
    recordGameOver() {
      const now = performance.now()
      failTimes.push(now)
      prune(now)
      if (failTimes.length >= FAILS_FOR_COMFORT) {
        offset = Math.max(OFFSET_MIN, offset + COMFORT_STEP)
        failTimes.length = 0
      }
    },

    /** Call after win streak is incremented for a non-final stage clear. */
    recordStageClear(winStreak) {
      if (winStreak >= 2) {
        offset = Math.min(OFFSET_MAX, offset + STAGE_CLEAR_STEP)
      }
    },

    recordFullRunWin() {
      offset = Math.min(OFFSET_MAX, offset + FULL_WIN_STEP)
    },

    getDifficultyOffset() {
      return offset
    },
  }
}
