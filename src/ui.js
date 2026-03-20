import { animate } from 'animejs/animation'
import { playStageTransition as playStageTransitionFx } from './fx.js'
import { lerpHex, parseColorToHex } from './themes.js'

/**
 * @typedef {import('./themes.js').StageTheme} StageTheme
 */

const THEME_TWEEN_MS = 420

/**
 * Binds to the game shell in `container` (markup lives in index.html) and returns HUD helpers.
 * @param {HTMLElement} container
 */
export function mountUI(container) {
  const el = container.querySelector('[data-game-root]')
  if (!el) throw new Error('[data-game-root] missing — check index.html')
  const hudIndex = container.querySelector('[data-hud-index]')
  const hudTotal = container.querySelector('[data-hud-total]')
  const hudName = container.querySelector('[data-hud-name]')
  const view = container.querySelector('[data-game-view]')
  const gameInner = container.querySelector('[data-game-inner]')
  const gamePlayfield = container.querySelector('[data-game-playfield]')
  const obstaclesLayer = container.querySelector('[data-obstacles-layer]')
  const coinsLayer = container.querySelector('[data-coins-layer]')
  const playerWrap = container.querySelector('[data-player-wrap]')
  const player = container.querySelector('.player')
  const playerEmoji = container.querySelector('[data-player-emoji]')
  const scoreValue = container.querySelector('[data-score-value]')
  const scorePop = container.querySelector('[data-score-pop]')
  const stageToast = container.querySelector('[data-stage-toast]')
  const gameOverEl = container.querySelector('[data-game-over]')
  const leaderboardEl = container.querySelector('[data-leaderboard]')
  const restartBtn = container.querySelector('[data-game-restart]')
  const gameOverTitleEl = container.querySelector('[data-game-over-title]')
  const hudStreak = container.querySelector('[data-hud-streak]')
  const hudStreakValue = container.querySelector('[data-hud-streak-value]')
  const winEl = container.querySelector('[data-win]')
  const stageTransitionEl = container.querySelector('[data-stage-transition]')

  /** @type {import('animejs/animation').JSAnimation | null} */
  let themeAnim = null

  /**
   * @param {import('./leaderboard.js').LeaderboardEntry[]} entries
   * @param {string | null} highlightId
   */
  function renderLeaderboard(entries, highlightId) {
    if (!leaderboardEl) return
    leaderboardEl.replaceChildren()
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]
      const li = document.createElement('li')
      li.className = 'leaderboard__row'
      if (e.id === highlightId) li.classList.add('leaderboard__row--current')
      li.textContent = `${i + 1}. ${e.score}`
      leaderboardEl.appendChild(li)
    }
  }

  return {
    root: el,
    view,
    gameInner,
    obstaclesLayer,
    coinsLayer,
    playerWrap,
    player,
    playerEmoji,
    scoreEl: scoreValue,
    scorePop,
    stageToast,
    celebration: container.querySelector('[data-celebration]'),
    setHudTotal(total) {
      if (hudTotal) hudTotal.textContent = String(total)
    },
    /** @param {number} value */
    setScore(value) {
      if (scoreValue) scoreValue.textContent = String(value)
    },
    /**
     * @param {number} zeroBasedIndex
     * @param {{ name: string } | null} stage
     */
    setHud(zeroBasedIndex, stage) {
      if (hudIndex) hudIndex.textContent = String(zeroBasedIndex + 1)
      if (hudName) hudName.textContent = stage?.name ?? '—'
    },
    /**
     * Flash + zoom on the playfield, then runs `onAfter` (e.g. `applyTheme`).
     * @param {() => void} onAfter
     */
    runStageTransition(onAfter) {
      playStageTransitionFx(stageTransitionEl, gamePlayfield, onAfter)
    },
    /**
     * Animates `--bg-start`, `--bg-end`, `--accent` on `document.documentElement` (no DOM reload).
     */
    applyTheme(theme) {
      const root = document.documentElement
      const meta = document.querySelector('meta[name="theme-color"]')

      if (themeAnim) {
        themeAnim.revert()
        themeAnim = null
      }

      const from = {
        bgStart: parseColorToHex(getComputedStyle(root).getPropertyValue('--bg-start') || theme.bgStart),
        bgEnd: parseColorToHex(getComputedStyle(root).getPropertyValue('--bg-end') || theme.bgEnd),
        accent: parseColorToHex(getComputedStyle(root).getPropertyValue('--accent') || theme.accent),
      }
      const to = {
        bgStart: theme.bgStart.toLowerCase(),
        bgEnd: theme.bgEnd.toLowerCase(),
        accent: theme.accent.toLowerCase(),
      }

      const unchanged =
        from.bgStart === to.bgStart && from.bgEnd === to.bgEnd && from.accent === to.accent

      if (unchanged) {
        root.style.setProperty('--bg-start', theme.bgStart)
        root.style.setProperty('--bg-end', theme.bgEnd)
        root.style.setProperty('--accent', theme.accent)
        meta?.setAttribute('content', theme.accent)
        return
      }

      const o = { t: 0 }
      themeAnim = animate(o, {
        t: [0, 1],
        duration: THEME_TWEEN_MS,
        ease: 'outCubic',
        onUpdate: () => {
          const t = o.t
          root.style.setProperty('--bg-start', lerpHex(from.bgStart, to.bgStart, t))
          root.style.setProperty('--bg-end', lerpHex(from.bgEnd, to.bgEnd, t))
          root.style.setProperty('--accent', lerpHex(from.accent, to.accent, t))
          meta?.setAttribute('content', lerpHex(from.accent, to.accent, t))
        },
        onComplete: () => {
          themeAnim = null
          root.style.setProperty('--bg-start', theme.bgStart)
          root.style.setProperty('--bg-end', theme.bgEnd)
          root.style.setProperty('--accent', theme.accent)
          meta?.setAttribute('content', theme.accent)
        },
      })
    },
    /** Consecutive stage clears this run; hidden when 0. */
    setStreak(count) {
      const n = Math.max(0, Math.floor(count))
      if (hudStreakValue) hudStreakValue.textContent = String(n)
      if (hudStreak) {
        hudStreak.toggleAttribute('hidden', n <= 0)
        hudStreak.setAttribute('aria-hidden', n <= 0 ? 'true' : 'false')
      }
    },
    restartBtn,
    /**
     * @param {boolean} visible
     * @param {null | { entries: import('./leaderboard.js').LeaderboardEntry[]; highlightId: string | null }} [leaderboard]
     * @param {{ nearStageEnd?: boolean }} [options]
     */
    setGameOverVisible(visible, leaderboard = null, options = {}) {
      if (!gameOverEl) return
      gameOverEl.toggleAttribute('hidden', !visible)
      gameOverEl.setAttribute('aria-hidden', visible ? 'false' : 'true')
      if (!visible) {
        if (leaderboardEl) leaderboardEl.replaceChildren()
        if (gameOverTitleEl) gameOverTitleEl.textContent = 'Game Over'
        return
      }
      if (gameOverTitleEl) {
        gameOverTitleEl.textContent = options.nearStageEnd ? 'SO CLOSE 🔥 Try again!' : 'Game Over'
      }
      if (leaderboard) renderLeaderboard(leaderboard.entries, leaderboard.highlightId)
    },
    /** @param {boolean} visible */
    setWinVisible(visible) {
      if (!winEl) return
      winEl.toggleAttribute('hidden', !visible)
      winEl.setAttribute('aria-hidden', visible ? 'false' : 'true')
    },
  }
}
