const STORAGE_KEY = 'retro-stage-runner-leaderboard'

/**
 * @typedef {{ score: number; id: string }} LeaderboardEntry
 */

/**
 * @returns {LeaderboardEntry[]}
 */
export function loadLeaderboard() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    return arr
      .map((x) => ({
        score: Number(x.score),
        id: String(x.id ?? ''),
      }))
      .filter((x) => x.id && Number.isFinite(x.score))
  } catch {
    return []
  }
}

/** @param {LeaderboardEntry[]} entries */
export function saveLeaderboard(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 5)))
}

/**
 * Insert a score, keep top 5 (desc). Ties: newer id sorts first.
 * @param {number} score
 * @returns {{ entries: LeaderboardEntry[]; highlightId: string | null }}
 */
export function addScoreEntry(score) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  const prev = loadLeaderboard()
  const merged = [...prev, { score, id }]
  merged.sort((a, b) => b.score - a.score || b.id.localeCompare(a.id))
  const top = merged.slice(0, 5)
  saveLeaderboard(top)
  const idx = top.findIndex((e) => e.id === id)
  return { entries: top, highlightId: idx >= 0 ? id : null }
}
