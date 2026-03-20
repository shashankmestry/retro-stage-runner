/**
 * @typedef {object} StageTheme
 * @property {string} bgStart — gradient start (page + playfield)
 * @property {string} bgEnd — gradient end
 * @property {string} accent — UI / focus / neon accents
 */

/** One theme per stage index (0-based). */
/** @type {StageTheme[]} */
export const STAGE_THEMES = [
  {
    bgStart: '#050508',
    bgEnd: '#0c1422',
    accent: '#a78bfa',
  },
  {
    bgStart: '#030a10',
    bgEnd: '#0a1c28',
    accent: '#22d3ee',
  },
  {
    bgStart: '#0a0514',
    bgEnd: '#180a1e',
    accent: '#f472b6',
  },
  {
    bgStart: '#100805',
    bgEnd: '#1a1208',
    accent: '#fb923c',
  },
  {
    bgStart: '#05020c',
    bgEnd: '#140818',
    accent: '#e879f9',
  },
]

/**
 * @param {number} stageIndex 0-based
 * @returns {StageTheme}
 */
export function getTheme(stageIndex) {
  return STAGE_THEMES[stageIndex] ?? STAGE_THEMES[0]
}

/**
 * Normalize CSS color string from `getComputedStyle` to `#rrggbb`.
 * @param {string} css
 */
export function parseColorToHex(css) {
  const s = css.trim()
  if (s.startsWith('#')) {
    let h = s.slice(1)
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    if (h.length === 6) return `#${h.toLowerCase()}`
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  if (m) {
    const r = +m[1]
    const g = +m[2]
    const b = +m[3]
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
  }
  return '#000000'
}

/** @param {string} hex */
function hexToRgb(hex) {
  const h = parseColorToHex(hex).slice(1)
  const n = parseInt(h, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

/**
 * @param {string} from
 * @param {string} to
 * @param {number} t 0–1
 */
export function lerpHex(from, to, t) {
  const u = Math.max(0, Math.min(1, t))
  const a = hexToRgb(from)
  const b = hexToRgb(to)
  const r = Math.round(a.r + (b.r - a.r) * u)
  const g = Math.round(a.g + (b.g - a.g) * u)
  const bl = Math.round(a.b + (b.b - a.b) * u)
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`
}
