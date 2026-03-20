import { createAdaptiveDifficulty } from './adaptive.js'
import { BASE_SPEED_MAX, computeDifficulty, difficultyParams } from './difficulty.js'
import { getTheme } from './themes.js'
import { addScoreEntry } from './leaderboard.js'
import { getStage, STAGE_COUNT } from './stages.js'
import {
  animateScoreTo,
  playCameraShake,
  playCoinCollect,
  playJumpSquash,
  playObstacleEnter,
  playObstacleAmbient,
  playCoinFloat,
  playPlayerIdle,
  playScorePop,
  playStageProgression,
  setScoreImmediate,
  stopPlayerIdle,
} from './fx.js'

const MAX_DT = 0.05
/** Upward velocity applied on jump (px/s). Higher = longer airtime → more scroll while airborne. */
const JUMP_VELOCITY = 1020
/** Must match `.obstacle` width in CSS (px). */
const OBSTACLE_WIDTH = 40
/** Must match `.obstacle` height in CSS (px). */
const OBSTACLE_HEIGHT = 48
/** Must match `.player` width/height in CSS (px). */
const PLAYER_SIZE = 36
/** Matches `left: 18%` on `.player`. */
const PLAYER_LEFT_RATIO = 0.18
/** Matches `bottom: 3px` on player / obstacle / ground strip. */
const GROUND_OFFSET = 3
/** Bonus points added when clearing a stage (before next stage starts). */
const STAGE_CLEAR_BONUS = 20

const OBSTACLE_EMOJIS = ['⚡', '🧱', '🚧']
/** Extra horizontal clearance (px) before spawning the next obstacle when the rightmost one is a brick wall. */
const BRICK_EXTRA_GAP_PX = 52
/** Fixed AABB for 💎 (px); not tied to glyph shape. */
const COIN_SIZE = 32
/** Points per diamond. */
const COIN_VALUE = 8
/** Coin bottom must be above this (px from ground) so it is not “on the floor”. */
const COIN_LIFT_MIN = 28
/**
 * Coin bottom must be above standing player top so collection requires a jump
 * (same y-universe as player bottom height `y`).
 */
const COIN_LIFT_STAND_CLEAR = PLAYER_SIZE + 6
/** Stay this far under apex reach so the gem is safely inside the jump arc (px). */
const COIN_REACH_MARGIN = 10

/**
 * Death with at most this much time left on the stage timer shows the “so close” message.
 * Capped per-stage so short stages still feel fair.
 */
function nearStageEndThresholdMs(stageDurationMs) {
  return Math.min(2800, Math.max(900, stageDurationMs * 0.2))
}

const POINTER_DOWN_OPTS = { passive: false }

/** Max pooled obstacle/coin roots (extra instances are dropped for GC). */
const MAX_OBSTACLE_POOL = 28
const MAX_COIN_POOL = 28

/** Player overlaps inflated obstacle box but not the real hitbox → near-miss (px). */
const NEAR_MISS_MARGIN = 9
/** How long scroll slows after a near-miss (ms). */
const NEAR_MISS_SLOW_MS = 260
/** Before another near-miss can trigger (ms). */
const NEAR_MISS_COOLDOWN_MS = 480
/** Multiplier applied to {@link state.currentSpeed} during near-miss (player physics unchanged). */
const NEAR_MISS_SPEED_MULT = 0.68
/** Extra scroll speed (px/s) per second elapsed in the current stage — subtle continuous ramp. */
const STAGE_TIME_SPEED_RAMP = 1.85
/**
 * Additive base-speed bonus per stage index (0-based). Small steps keep transitions smooth alongside
 * {@link computeDifficulty}, which already nudges the difficulty scalar at each stage.
 */
const STAGE_INDEX_SPEED_BONUS_PX = 2.5
/**
 * Hard ceiling for scroll speed (px/s). Keeps stacked bonuses/ramp from making the run unreactable.
 * Set above {@link BASE_SPEED_MAX} to allow curve + stage/time extras, then clamp.
 */
const MAX_SCROLL_SPEED = BASE_SPEED_MAX + 140
/**
 * Exponential smoothing for scroll speed (higher = faster catch-up to target).
 * {@link syncScrollSpeed} uses `lerp(current, target, 1 - exp(-lambda * dt))`.
 */
const SCROLL_SPEED_LERP_LAMBDA = 6.5

/**
 * Perceived pace: gradually shorten spawn interval over stage time (does not change scroll speed).
 * `spawnInterval *= max(MIN, 1 - elapsedSec * RATE)`.
 */
const SPAWN_INTERVAL_TIGHTEN_PER_SEC = 0.002
const SPAWN_INTERVAL_MULT_MIN = 0.8

/** Caps combined stage-time + stage-index stress for background visuals (0–1). */
const PERCEIVED_STRESS_TIME_SCALE = 0.024
const PERCEIVED_STRESS_STAGE_WEIGHT = 0.055
/** Max animation-speed boost (duration divisor on `.game-area__inner`). */
const PERCEIVED_MOTION_MAX_BOOST = 0.38
/** Max extra blur on background layer (px). */
const PERCEIVED_BLUR_MAX_PX = 0.55

/**
 * @param {number} a
 * @param {number} b
 * @param {number} t
 */
function lerp(a, b, t) {
  return a + (b - a) * t
}

function prefersReducedMotion() {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Axis-aligned boxes; origin bottom-left of playfield, y up (px).
 * @param {{ left: number; bottom: number; right: number; top: number }} a
 * @param {{ left: number; bottom: number; right: number; top: number }} b
 */
function boxesOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom
}

/**
 * @param {{ left: number; bottom: number; right: number; top: number }} box
 * @param {number} m
 */
function inflateAabb(box, m) {
  return {
    left: box.left - m,
    right: box.right + m,
    bottom: box.bottom - m,
    top: box.top + m,
  }
}

/**
 * Peak height of player bottom `y` for current jump physics (px).
 * @param {number} gravity
 * @param {number} jumpMul
 */
function peakJumpHeight(gravity, jumpMul) {
  const vy0 = JUMP_VELOCITY * jumpMul
  return (vy0 * vy0) / (2 * gravity)
}

/**
 * Random coin bottom height above ground (px). minY / maxY from jump apex so gems stay reachable.
 * @param {number} gravity
 * @param {number} jumpMul
 */
function randomCoinLift(gravity, jumpMul) {
  const apex = peakJumpHeight(gravity, jumpMul)
  const minY = Math.max(COIN_LIFT_MIN, COIN_LIFT_STAND_CLEAR)
  const maxY = Math.max(minY + 4, apex + PLAYER_SIZE - COIN_REACH_MARGIN)
  return minY + Math.random() * (maxY - minY)
}

/**
 * @param {ReturnType<typeof import('./ui.js').mountUI>} ui
 */
export function createGame(ui) {
  let stageIndex = 0

  /**
   * @type {{
   *   running: boolean
   *   baseSpeed: number — curve speed + per-stage bonus (px/s)
   *   currentSpeed: number
   *   speedScale: number
   *   gravity: number
   * }}
   */
  const state = {
    running: false,
    /** Target scroll speed from difficulty (px/s). */
    baseSpeed: 0,
    /** Smoothed scroll speed — lerped toward target each frame (px/s). */
    currentSpeed: 0,
    /** Global multiplier for dynamic scaling (buffs, scripted tempo, etc.). */
    speedScale: 1,
    gravity: 2400,
  }
  /** From current stage; scales {@link JUMP_VELOCITY}. */
  let jumpMul = 1
  /** Skip redundant player transform writes when y unchanged. */
  let lastRenderY = NaN

  /** Height above ground (px). Positive = in the air. */
  let y = 0
  /** Vertical velocity (px/s). Positive = up. */
  let vy = 0

  let rafId = 0
  let lastTime = 0

  ui.setHudTotal(STAGE_COUNT)

  const playerWrap = ui.playerWrap
  const player = ui.player
  const playerEmoji = ui.playerEmoji
  const scoreEl = ui.scoreEl
  const scorePop = ui.scorePop
  const stageToast = ui.stageToast
  const celebrationEl = ui.celebration
  const view = ui.view
  const gameInner = ui.gameInner
  const obstaclesLayer = ui.obstaclesLayer
  const coinsLayer = ui.coinsLayer
  if (!playerWrap) throw new Error('[data-player-wrap] missing — check index.html')
  if (!player) throw new Error('.player missing — check index.html')
  if (!view) throw new Error('[data-game-view] missing — check index.html')
  if (!gameInner) throw new Error('[data-game-inner] missing — check index.html')
  if (!obstaclesLayer) throw new Error('[data-obstacles-layer] missing — check index.html')
  if (!coinsLayer) throw new Error('[data-coins-layer] missing — check index.html')

  ui.setGameOverVisible(false)
  ui.setWinVisible(false)

  /** @type {{ el: HTMLDivElement; x: number; ambient: import('animejs/animation').JSAnimation | null; enterAnim: import('animejs/animation').JSAnimation | null }[]} */
  let obstacles = []
  /** @type {{ el: HTMLDivElement; x: number; lift: number; floatAnim: import('animejs/animation').JSAnimation | null }[]} */
  let coins = []
  let spawnTimer = 0
  /** Seconds between spawn attempts; from difficulty curve. */
  let spawnInterval = 2.2
  /** Minimum horizontal gap (px) from rightmost obstacle to playfield right before a new spawn. */
  let gapPx = 240
  /** Time spent in the current stage (ms). */
  let stageElapsedMs = 0
  let score = 0
  /** Consecutive stages cleared this run; reset on death or new run. */
  let winStreak = 0

  /** >0 while obstacle scroll is eased after a close pass (ms). */
  let nearMissSlowMs = 0
  /** Prevents retriggering every frame while grazing (ms). */
  let nearMissCooldownMs = 0

  /** @type {HTMLDivElement[]} Detached `.obstacle` roots ready to reuse. */
  const obstaclePool = []
  /** @type {HTMLDivElement[]} Detached `.coin` roots ready to reuse. */
  const coinPool = []

  const adaptive = createAdaptiveDifficulty()

  function buildObstacleElement() {
    const el = document.createElement('div')
    el.className = 'obstacle'
    const inner = document.createElement('div')
    inner.className = 'obstacle__inner'
    const emoji = document.createElement('span')
    emoji.className = 'obstacle__emoji'
    inner.appendChild(emoji)
    el.appendChild(inner)
    return el
  }

  function buildCoinElement() {
    const el = document.createElement('div')
    el.className = 'coin'
    const emoji = document.createElement('span')
    emoji.className = 'coin__emoji'
    emoji.textContent = '💎'
    el.appendChild(emoji)
    return el
  }

  function acquireObstacleEl() {
    const el = obstaclePool.pop() ?? buildObstacleElement()
    obstaclesLayer.appendChild(el)
    return el
  }

  function acquireCoinEl() {
    const el = coinPool.pop() ?? buildCoinElement()
    coinsLayer.appendChild(el)
    return el
  }

  /**
   * @param {{ el: HTMLDivElement; enterAnim: import('animejs/animation').JSAnimation | null; ambient: import('animejs/animation').JSAnimation | null }} o
   */
  function releaseObstacleInstance(o) {
    o.enterAnim?.revert()
    o.ambient?.revert()
    o.enterAnim = null
    o.ambient = null
    const el = o.el
    el.remove()
    const inner = el.querySelector('.obstacle__inner')
    const emoji = el.querySelector('.obstacle__emoji')
    if (inner) inner.removeAttribute('style')
    if (emoji) emoji.removeAttribute('style')
    el.style.transform = ''
    if (obstaclePool.length < MAX_OBSTACLE_POOL) obstaclePool.push(el)
  }

  /** @param {{ el: HTMLDivElement; floatAnim: import('animejs/animation').JSAnimation | null }} c */
  function releaseCoinInstance(c) {
    c.floatAnim?.revert()
    c.floatAnim = null
    releaseCoinElement(c.el)
  }

  /** @param {HTMLDivElement} el */
  function releaseCoinElement(el) {
    el.remove()
    el.querySelectorAll('.coin-spark').forEach((n) => n.remove())
    const emoji = el.querySelector('.coin__emoji')
    if (emoji) emoji.removeAttribute('style')
    el.removeAttribute('style')
    if (coinPool.length < MAX_COIN_POOL) coinPool.push(el)
  }

  function isGrounded() {
    return y <= 0
  }

  function tryJump() {
    if (!state.running) return
    if (!isGrounded()) return
    vy = JUMP_VELOCITY * jumpMul
    playJumpSquash(player)
    const prev = score
    score += 1
    if (scoreEl) animateScoreTo(scoreEl, prev, score, 220)
    if (scorePop) playScorePop(scorePop)
  }

  /** @param {PointerEvent} e */
  function onPointerDown(e) {
    if (e.button !== 0) return
    tryJump()
    e.preventDefault()
  }

  view.addEventListener('pointerdown', onPointerDown, POINTER_DOWN_OPTS)

  /** @param {{ skipTheme?: boolean }} [opts] */
  function refreshHud(opts = {}) {
    ui.setHud(stageIndex, getStage(stageIndex))
    if (!opts.skipTheme) {
      ui.applyTheme(getTheme(stageIndex))
    }
  }

  function applyStageConfig() {
    const stage = getStage(stageIndex)
    if (!stage) return
    state.gravity = stage.gravity
    jumpMul = stage.jumpMultiplier
  }

  function resetPerceivedVisuals() {
    if (!gameInner) return
    gameInner.style.removeProperty('--perceived-motion')
    gameInner.style.removeProperty('--playfield-bg-blur')
  }

  /**
   * Faster background motion + slight blur from stage time/index only — does not affect scroll physics.
   */
  function updatePerceivedVisuals() {
    if (!gameInner || !state.running) return
    if (prefersReducedMotion()) {
      resetPerceivedVisuals()
      return
    }
    const elapsedSec = stageElapsedMs / 1000
    let stress = elapsedSec * PERCEIVED_STRESS_TIME_SCALE + stageIndex * PERCEIVED_STRESS_STAGE_WEIGHT
    if (stress > 1) stress = 1
    const motion = 1 + stress * PERCEIVED_MOTION_MAX_BOOST
    const blurPx = stress * PERCEIVED_BLUR_MAX_PX
    gameInner.style.setProperty('--perceived-motion', motion.toFixed(3))
    gameInner.style.setProperty('--playfield-bg-blur', `${blurPx.toFixed(3)}px`)
  }

  /**
   * Updates base speed, spawn interval, and gap from difficulty + session adaptive offset.
   * {@link state.baseSpeed} is curve output plus a small per-stage bonus (see {@link STAGE_INDEX_SPEED_BONUS_PX}).
   * Spawn cadence tightens slightly over stage time (see {@link SPAWN_INTERVAL_TIGHTEN_PER_SEC}) without changing scroll speed.
   */
  function applyDifficultyFromCurve() {
    const elapsedSec = stageElapsedMs / 1000
    const raw = computeDifficulty(stageIndex, elapsedSec)
    const d = Math.max(0, raw + adaptive.getDifficultyOffset())
    const p = difficultyParams(d)
    const stageBonus = stageIndex * STAGE_INDEX_SPEED_BONUS_PX
    state.baseSpeed = p.baseSpeed + stageBonus
    const spawnMult = Math.max(SPAWN_INTERVAL_MULT_MIN, 1 - elapsedSec * SPAWN_INTERVAL_TIGHTEN_PER_SEC)
    spawnInterval = p.spawnInterval * spawnMult
    gapPx = p.gapPx
  }

  /**
   * Lerps {@link state.currentSpeed} toward the clamped target (no instant jumps).
   * Target = `min((baseSpeed + elapsedSec * ramp) * nearMiss * speedScale, MAX_SCROLL_SPEED)`.
   * {@link stageElapsedMs} must be updated for the current frame before this runs.
   * @param {number} dt seconds since last frame
   */
  function syncScrollSpeed(dt) {
    const nearMult = nearMissSlowMs > 0 ? NEAR_MISS_SPEED_MULT : 1
    const elapsedSec = stageElapsedMs / 1000
    const ramped = state.baseSpeed + elapsedSec * STAGE_TIME_SPEED_RAMP
    const raw = ramped * nearMult * state.speedScale
    const target = Math.min(raw, MAX_SCROLL_SPEED)
    const t = 1 - Math.exp(-SCROLL_SPEED_LERP_LAMBDA * dt)
    state.currentSpeed = lerp(state.currentSpeed, target, t)
  }

  /**
   * Horizontal space from the rightmost obstacle edge to the playfield right edge.
   * @param {number} innerW
   */
  function gapToSpawnEdge(innerW) {
    if (obstacles.length === 0) return Infinity
    let maxRight = -Infinity
    for (let i = 0; i < obstacles.length; i++) {
      const r = obstacles[i].x + OBSTACLE_WIDTH
      if (r > maxRight) maxRight = r
    }
    return innerW - maxRight
  }

  /** When the leading (rightmost) obstacle is 🧱, require more runway so jumps don’t land into the next spawn. */
  function brickLeadExtraGapPx() {
    if (obstacles.length === 0) return 0
    let lead = obstacles[0]
    let maxR = lead.x + OBSTACLE_WIDTH
    for (let i = 1; i < obstacles.length; i++) {
      const r = obstacles[i].x + OBSTACLE_WIDTH
      if (r > maxR) {
        maxR = r
        lead = obstacles[i]
      }
    }
    const emoji = lead.el.querySelector('.obstacle__emoji')?.textContent
    return emoji === '🧱' ? BRICK_EXTRA_GAP_PX : 0
  }

  function advanceStage() {
    stageElapsedMs = 0
    spawnTimer = 0
    clearObstacles()

    winStreak += 1
    ui.setStreak(winStreak)

    if (stageIndex + 1 < STAGE_COUNT) {
      adaptive.recordStageClear(winStreak)
      stageIndex += 1
      applyStageConfig()
      applyDifficultyFromCurve()
      refreshHud({ skipTheme: true })

      const fromScore = score
      score += STAGE_CLEAR_BONUS
      playStageProgression({
        stageToast,
        celebrationEl,
        scoreEl,
        fromScore,
        toScore: score,
      })

      ui.runStageTransition(() => {
        ui.applyTheme(getTheme(stageIndex))
      })
    } else {
      adaptive.recordFullRunWin()
      state.running = false
      state.baseSpeed = 0
      state.currentSpeed = 0
      resetPerceivedVisuals()
      stopPlayerIdle()
      ui.setWinVisible(true)
    }
  }

  function applyPlayerTransform() {
    if (y === lastRenderY) return
    lastRenderY = y
    playerWrap.style.transform = `translateY(${-y}px)`
  }

  function clearObstacles() {
    for (const o of obstacles) {
      releaseObstacleInstance(o)
    }
    obstacles = []
    for (const c of coins) {
      releaseCoinInstance(c)
    }
    coins = []
    spawnTimer = 0
  }

  function spawnObstacle(innerW) {
    const el = acquireObstacleEl()
    el.setAttribute('aria-hidden', 'true')
    const inner = el.querySelector('.obstacle__inner')
    const emoji = el.querySelector('.obstacle__emoji')
    if (!inner || !emoji) return
    emoji.textContent = OBSTACLE_EMOJIS[(Math.random() * OBSTACLE_EMOJIS.length) | 0]
    const x = innerW
    el.style.transform = `translate3d(${x}px, 0, 0)`
    const enterAnim = playObstacleEnter(inner)
    const o = { el, x, ambient: null, enterAnim }
    obstacles.push(o)
    const startAmbient = () => {
      if (!emoji.isConnected) return
      o.ambient = playObstacleAmbient(emoji)
    }
    if (enterAnim) {
      enterAnim.then(startAmbient)
    } else {
      startAmbient()
    }
  }

  function spawnCoin(innerW) {
    const lift = randomCoinLift(state.gravity, jumpMul)
    const el = acquireCoinEl()
    el.setAttribute('aria-hidden', 'true')
    el.style.bottom = `${GROUND_OFFSET + lift}px`
    const emoji = el.querySelector('.coin__emoji')
    if (!emoji) return
    const x = innerW
    el.style.transform = `translate3d(${x}px, 0, 0)`
    const floatAnim = playCoinFloat(emoji)
    coins.push({ el, x, lift, floatAnim })
  }

  function stepObstacles(dt, innerW) {
    spawnTimer += dt
    while (spawnTimer >= spawnInterval) {
      if (gapToSpawnEdge(innerW) < gapPx + brickLeadExtraGapPx()) break
      spawnTimer -= spawnInterval
      spawnObstacle(innerW)
      spawnCoin(innerW)
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i]
      o.x -= state.currentSpeed * dt
      o.el.style.transform = `translate3d(${o.x}px, 0, 0)`
      if (o.x + OBSTACLE_WIDTH < 0) {
        releaseObstacleInstance(o)
        obstacles.splice(i, 1)
      }
    }

    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i]
      c.x -= state.currentSpeed * dt
      c.el.style.transform = `translate3d(${c.x}px, 0, 0)`
      if (c.x + COIN_SIZE < 0) {
        releaseCoinInstance(c)
        coins.splice(i, 1)
      }
    }
  }

  function coinHitBox(c) {
    const bottom = GROUND_OFFSET + c.lift
    return {
      left: c.x,
      bottom,
      right: c.x + COIN_SIZE,
      top: bottom + COIN_SIZE,
    }
  }

  function collectCoin(index) {
    const c = coins[index]
    coins.splice(index, 1)
    c.floatAnim?.revert()
    c.floatAnim = null
    const prev = score
    score += COIN_VALUE
    if (scoreEl) animateScoreTo(scoreEl, prev, score, 200)
    playCoinCollect(c.el, {
      onRelease: (el) => releaseCoinElement(el),
    })
  }

  function checkCoinCollisions(iw) {
    const p = playerHitBox(iw)
    for (let i = coins.length - 1; i >= 0; i--) {
      if (boxesOverlap(p, coinHitBox(coins[i]))) {
        collectCoin(i)
      }
    }
  }

  function playerHitBox(iw) {
    const left = iw * PLAYER_LEFT_RATIO
    const bottom = GROUND_OFFSET + y
    return {
      left,
      bottom,
      right: left + PLAYER_SIZE,
      top: bottom + PLAYER_SIZE,
    }
  }

  function obstacleHitBox(o) {
    const left = o.x
    const bottom = GROUND_OFFSET
    return {
      left,
      bottom,
      right: left + OBSTACLE_WIDTH,
      top: bottom + OBSTACLE_HEIGHT,
    }
  }

  function checkCollisions(iw) {
    const p = playerHitBox(iw)
    for (let i = 0; i < obstacles.length; i++) {
      if (boxesOverlap(p, obstacleHitBox(obstacles[i]))) return true
    }
    return false
  }

  /** Inflated overlap without real overlap = close pass. */
  function checkNearMissTrigger(iw) {
    if (nearMissSlowMs > 0 || nearMissCooldownMs > 0) return
    const p = playerHitBox(iw)
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacleHitBox(obstacles[i])
      if (boxesOverlap(p, inflateAabb(obs, NEAR_MISS_MARGIN)) && !boxesOverlap(p, obs)) {
        nearMissSlowMs = NEAR_MISS_SLOW_MS
        nearMissCooldownMs = NEAR_MISS_COOLDOWN_MS
        return
      }
    }
  }

  function gameOver() {
    adaptive.recordGameOver()
    state.running = false
    state.baseSpeed = 0
    state.currentSpeed = 0
    resetPerceivedVisuals()
    stopPlayerIdle()
    playCameraShake(gameInner)
    ui.setWinVisible(false)
    winStreak = 0
    ui.setStreak(0)
    const stage = getStage(stageIndex)
    const remaining = stage ? stage.durationMs - stageElapsedMs : 0
    const nearStageEnd =
      stage != null &&
      remaining > 0 &&
      remaining <= nearStageEndThresholdMs(stage.durationMs)
    const lb = addScoreEntry(score)
    ui.setGameOverVisible(true, lb, { nearStageEnd })
  }

  function step(dt) {
    const innerW = gameInner.clientWidth
    const dtMs = dt * 1000

    if (nearMissSlowMs > 0) {
      nearMissSlowMs = Math.max(0, nearMissSlowMs - dtMs)
    }
    if (nearMissCooldownMs > 0) {
      nearMissCooldownMs = Math.max(0, nearMissCooldownMs - dtMs)
    }

    stageElapsedMs += dtMs

    vy -= state.gravity * dt
    y += vy * dt

    if (y <= 0) {
      y = 0
      if (vy < 0) vy = 0
    }

    applyPlayerTransform()
    applyDifficultyFromCurve()
    syncScrollSpeed(dt)
    updatePerceivedVisuals()
    stepObstacles(dt, innerW)

    if (checkCollisions(innerW)) {
      gameOver()
      return
    }

    checkNearMissTrigger(innerW)

    checkCoinCollisions(innerW)

    const stage = getStage(stageIndex)
    if (stage && stageElapsedMs >= stage.durationMs) {
      advanceStage()
    }
  }

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, MAX_DT)
    lastTime = now

    if (state.running) {
      step(dt)
    }

    rafId = requestAnimationFrame(frame)
  }

  function beginLoop() {
    if (rafId) return
    lastTime = performance.now()
    rafId = requestAnimationFrame(frame)
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  function start() {
    stopPlayerIdle()
    stageIndex = 0
    refreshHud()

    state.running = true
    state.speedScale = 1
    state.currentSpeed = 0
    resetPerceivedVisuals()

    clearObstacles()
    ui.setGameOverVisible(false)
    ui.setWinVisible(false)

    score = 0
    if (scoreEl) setScoreImmediate(scoreEl, 0)

    winStreak = 0
    ui.setStreak(0)

    nearMissSlowMs = 0
    nearMissCooldownMs = 0

    stageElapsedMs = 0
    applyStageConfig()
    applyDifficultyFromCurve()

    y = 0
    vy = 0
    lastRenderY = NaN
    applyPlayerTransform()

    beginLoop()
    if (playerEmoji) playPlayerIdle(playerEmoji)
  }

  return {
    start,
  }
}
