// Island Stats helpers: reading island codes people paste, and turning Epic's
// metric series into the numbers the page shows. Free of React.
import type { MetricPoint } from '../api/islandsApi'

// Accepts "1865-4829-7018", "186548297018", "1865 4829 7018" or a full link
// like https://www.fortnite.com/@creator/1865-4829-7018 — returns XXXX-XXXX-XXXX.
export const parseIslandCode = (text: string): string | null => {
  const match = text.match(/(\d{4})\D?(\d{4})\D?(\d{4})/)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null
}

// Values Epic hides (too small to report) come back as null.
export const values = (points?: MetricPoint[]) =>
  (points ?? []).map(p => p.value).filter((v): v is number => v != null)

export const latest = (points?: MetricPoint[]) => {
  const v = values(points)
  return v.length ? v[v.length - 1] : null
}

export const maxOf = (points?: MetricPoint[]) => {
  const v = values(points)
  return v.length ? Math.max(...v) : null
}

export const sumOf = (points?: MetricPoint[]) => {
  const v = values(points)
  return v.length ? v.reduce((a, b) => a + b, 0) : null
}

export const formatNumber = (n: number | null | undefined, decimals = 0) =>
  n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

export const formatPercent = (n: number | null | undefined) =>
  n == null ? '—' : `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`

// ── Recently viewed (kept in the visitor's browser) ───────────────────────────

export interface RecentIsland { code: string; title: string }

const RECENT_KEY = 'fnhub.islands.recent'
const MAX_RECENT = 8

export const loadRecent = (): RecentIsland[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(raw)
      ? raw.filter(r => typeof r?.code === 'string' && typeof r?.title === 'string').slice(0, MAX_RECENT)
      : []
  } catch {
    return []
  }
}

export const saveRecent = (list: RecentIsland[], island: RecentIsland): RecentIsland[] => {
  const next = [island, ...list.filter(r => r.code !== island.code)].slice(0, MAX_RECENT)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
  return next
}
