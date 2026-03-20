import { animate } from 'animejs/animation'
import { createTimeline } from 'animejs/timeline'
import { stagger } from 'animejs/utils'

/** @type {import('animejs/animation').JSAnimation | null} */
let scoreAnim = null
/** @type {import('animejs/animation').JSAnimation | null} */
let idleAnim = null

/**
 * Subtle vertical float on the emoji (transform only; separate from `.player` squash).
 * @param {HTMLElement} emojiEl
 */
export function playPlayerIdle(emojiEl) {
  stopPlayerIdle()
  if (!emojiEl) return
  idleAnim = animate(emojiEl, {
    y: { from: -2.5, to: 2.5 },
    duration: 850,
    ease: 'inOutSine',
    loop: true,
    alternate: true,
  })
}

export function stopPlayerIdle() {
  if (idleAnim) {
    idleAnim.revert()
    idleAnim = null
  }
}

/**
 * Stage complete: flash overlay + slight playfield zoom, then `onComplete` (e.g. apply theme).
 * @param {HTMLElement | null} overlayEl
 * @param {HTMLElement | null} playfieldEl — usually `[data-game-playfield]`
 * @param {() => void} [onComplete]
 */
export function playStageTransition(overlayEl, playfieldEl, onComplete) {
  if (!overlayEl || !playfieldEl) {
    onComplete?.()
    return
  }
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    onComplete?.()
    return
  }

  overlayEl.style.transformOrigin = '50% 50%'
  playfieldEl.style.transformOrigin = '50% 50%'

  createTimeline({
    onComplete: () => {
      overlayEl.style.opacity = ''
      playfieldEl.style.transform = ''
      onComplete?.()
    },
  })
    .add(
      overlayEl,
      {
        opacity: [0, 0.38, 0],
        duration: 340,
        ease: 'inOutSine',
      },
      0,
    )
    .add(
      playfieldEl,
      {
        scale: [1, 1.045, 1],
        duration: 420,
        ease: 'outCubic',
      },
      0,
    )
}

/**
 * Stronger squash → stretch → settle on jump (transform only, &lt; 300ms).
 * @param {HTMLElement} playerInner
 */
export function playJumpSquash(playerInner) {
  createTimeline({ defaults: { ease: 'outCubic' } })
    .add(playerInner, {
      scaleX: { from: 1, to: 1.22 },
      scaleY: { from: 1, to: 0.64 },
      duration: 72,
    })
    .add(
      playerInner,
      {
        scaleX: { from: 1.22, to: 0.92 },
        scaleY: { from: 0.64, to: 1.14 },
        duration: 88,
      },
      '>',
    )
    .add(
      playerInner,
      {
        scaleX: { from: 0.92, to: 1 },
        scaleY: { from: 1.14, to: 1 },
        duration: 96,
      },
      '>',
    )
}

/**
 * Obstacle inner: fade + slide in from the right (transform + opacity).
 * @param {HTMLElement} innerEl
 * @returns {import('animejs/animation').JSAnimation | null}
 */
export function playObstacleEnter(innerEl) {
  if (!innerEl) return null
  return animate(innerEl, {
    opacity: { from: 0, to: 1 },
    x: { from: 22, to: 0 },
    duration: 260,
    ease: 'outCubic',
  })
}

/**
 * Looped subtle motion on obstacle emoji (transform only). Caller must `.revert()` before DOM removal.
 * @param {HTMLElement} emojiEl
 * @returns {import('animejs/animation').JSAnimation | null}
 */
export function playObstacleAmbient(emojiEl) {
  if (!emojiEl) return null
  return animate(emojiEl, {
    rotate: { from: -5, to: 5 },
    scale: { from: 0.94, to: 1.06 },
    duration: 1000,
    ease: 'inOutSine',
    loop: true,
    alternate: true,
  })
}

/**
 * Subtle vertical float on the gem emoji (transform only). Caller must `.revert()` before collect/removal.
 * @param {HTMLElement} emojiEl
 * @returns {import('animejs/animation').JSAnimation | null}
 */
export function playCoinFloat(emojiEl) {
  if (!emojiEl) return null
  return animate(emojiEl, {
    y: { from: -3.5, to: 3.5 },
    duration: 1200,
    ease: 'inOutSine',
    loop: true,
    alternate: true,
  })
}

/**
 * Collect: timeline — diamond burst + sparkle ✦ burst (transform + opacity).
 * @param {HTMLElement} coinEl
 * @param {{ onRelease?: (el: HTMLElement) => void }} [options] — if `onRelease` is set, the coin is returned to a pool instead of removed from the DOM.
 */
export function playCoinCollect(coinEl, options = {}) {
  const { onRelease } = options
  const emoji = coinEl.querySelector('.coin__emoji')
  if (!emoji) {
    if (onRelease) onRelease(coinEl)
    else coinEl.remove()
    return
  }
  const sparks = []
  for (let i = 0; i < 4; i++) {
    const s = document.createElement('span')
    s.className = 'coin-spark'
    s.textContent = '✦'
    s.setAttribute('aria-hidden', 'true')
    coinEl.appendChild(s)
    sparks.push(s)
  }

  createTimeline({
    onComplete: () => {
      for (const s of sparks) s.remove()
      emoji.removeAttribute('style')
      coinEl.removeAttribute('style')
      if (onRelease) {
        onRelease(coinEl)
      } else {
        coinEl.remove()
      }
    },
  })
    .add(
      emoji,
      {
        scale: { from: 1, to: 1.32 },
        rotate: { from: 0, to: 14 },
        opacity: { from: 1, to: 0 },
        duration: 260,
        ease: 'outCubic',
      },
      0,
    )
    .add(
      sparks,
      {
        opacity: [0, 1, 0],
        scale: [0.35, 1.18, 0.45],
        y: [4, -24],
        duration: 240,
        ease: 'outQuad',
        delay: stagger(14, { from: 'center' }),
      },
      0,
    )
}

/**
 * Floating +1 pop near the top of the playfield.
 * @param {HTMLElement} popEl
 */
export function playScorePop(popEl) {
  animate(popEl, {
    opacity: { from: 0, to: 1 },
    scale: { from: 0.5, to: 1.12 },
    y: { from: 10, to: -8 },
    duration: 180,
    ease: 'outBack',
  }).then(() =>
    animate(popEl, {
      opacity: { from: 1, to: 0 },
      y: { from: -8, to: -36 },
      duration: 300,
      ease: 'inCubic',
    }),
  )
}

/**
 * Smoothly tween displayed score.
 * @param {HTMLElement} el
 * @param {number} from
 * @param {number} to
 * @param {number} [durationMs]
 */
export function animateScoreTo(el, from, to, durationMs = 320) {
  if (!el || from === to) {
    if (el) el.textContent = String(Math.round(to))
    return
  }
  if (scoreAnim) {
    scoreAnim.revert()
    scoreAnim = null
  }
  const o = { n: from }
  let lastShown = Math.round(from)
  scoreAnim = animate(o, {
    n: [from, to],
    duration: durationMs,
    ease: 'inOutCubic',
    onUpdate: () => {
      const v = Math.round(o.n)
      if (v !== lastShown) {
        lastShown = v
        el.textContent = String(v)
      }
    },
    onComplete: () => {
      el.textContent = String(Math.round(to))
      scoreAnim = null
    },
  })
}

/** @param {HTMLElement} el */
export function setScoreImmediate(el, value) {
  if (scoreAnim) {
    scoreAnim.revert()
    scoreAnim = null
  }
  if (el) el.textContent = String(Math.round(value))
}

/**
 * “Stage Complete” — fast in/out.
 * @param {HTMLElement} toastEl
 */
export function playStageCompleteBanner(toastEl) {
  toastEl.removeAttribute('hidden')
  toastEl.setAttribute('aria-hidden', 'false')
  animate(toastEl, {
    opacity: { from: 0, to: 1 },
    scale: { from: 0.78, to: 1 },
    y: { from: 16, to: 0 },
    duration: 240,
    ease: 'outBack',
  }).then(() =>
    animate(toastEl, {
      opacity: { from: 1, to: 0 },
      y: { from: 0, to: -10 },
      duration: 200,
      delay: 100,
      ease: 'inCubic',
    }),
  ).then(() => {
    toastEl.setAttribute('hidden', '')
    toastEl.setAttribute('aria-hidden', 'true')
  })
}

/**
 * Small radial spark burst at playfield center (transform + opacity only).
 * @param {HTMLElement} container
 */
export function playCelebration(container) {
  const sparks = container.querySelectorAll('.celebration__spark')
  if (!sparks.length) return
  animate(sparks, {
    opacity: [0, 1, 0],
    scale: [0.4, 1.1, 0.75],
    y: [6, -26],
    duration: 360,
    delay: stagger(28, { from: 'center' }),
    ease: 'outCubic',
  })
}

/**
 * Screen shake on hit (translate only, &lt; 300ms).
 * @param {HTMLElement} el
 */
export function playCameraShake(el) {
  if (!el) return
  el.style.willChange = 'transform'
  createTimeline({
    onComplete: () => {
      el.style.willChange = ''
    },
  }).add(el, {
    x: [0, -7, 6, -4, 3, 0],
    y: [0, 5, -6, 4, -2, 0],
    duration: 280,
    ease: 'outCubic',
  })
}

/**
 * Stage progression: banner + celebration + score (parallel).
 * @param {{
 *   stageToast: HTMLElement | null
 *   celebrationEl: HTMLElement | null
 *   scoreEl: HTMLElement | null
 *   fromScore: number
 *   toScore: number
 * }} p
 */
export function playStageProgression(p) {
  const { stageToast, celebrationEl, scoreEl, fromScore, toScore } = p
  if (stageToast) playStageCompleteBanner(stageToast)
  if (celebrationEl) playCelebration(celebrationEl)
  if (scoreEl && fromScore !== toScore) {
    animateScoreTo(scoreEl, fromScore, toScore, 420)
  }
}
