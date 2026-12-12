// Epic's official Fortnite Ecosystem API: free, no key, and it allows browser
// requests (CORS), so the site calls it directly instead of through /api/proxy.
// Covers public Creative / UEFN islands (not Epic's own Battle Royale modes).

const BASE = 'https://api.fortnite.com/ecosystem/v1'

export interface IslandInfo {
  code: string
  creatorCode?: string
  title?: string
  createdIn?: string
  tags?: string[]
}

export interface MetricPoint {
  value: number | null
  timestamp: string
}

export interface RetentionPoint {
  d1: number | null
  d7: number | null
  timestamp: string
}

export interface IslandMetrics {
  peakCCU?: MetricPoint[]
  uniquePlayers?: MetricPoint[]
  plays?: MetricPoint[]
  minutesPlayed?: MetricPoint[]
  averageMinutesPerPlayer?: MetricPoint[]
  favorites?: MetricPoint[]
  recommendations?: MetricPoint[]
  retention?: RetentionPoint[]
}

export class IslandNotFoundError extends Error {}

const getJson = async <T>(url: string): Promise<T> => {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (res.status === 404) throw new IslandNotFoundError('Island not found')
  if (!res.ok) throw new Error(`Island request failed (${res.status})`)
  return res.json() as Promise<T>
}

export const getIsland = (code: string) =>
  getJson<IslandInfo>(`${BASE}/islands/${encodeURIComponent(code)}`)

// Hourly numbers for the last 24 hours (Epic's default range for "hour").
export const getIslandHourly = (code: string) =>
  getJson<IslandMetrics>(`${BASE}/islands/${encodeURIComponent(code)}/metrics/hour`)

// Daily numbers for the last 7 days (the furthest back Epic allows).
export const getIslandDaily = (code: string) => {
  const from = new Date()
  from.setUTCDate(from.getUTCDate() - 7)
  from.setUTCHours(0, 0, 0, 0)
  const params = new URLSearchParams({ from: from.toISOString() })
  return getJson<IslandMetrics>(`${BASE}/islands/${encodeURIComponent(code)}/metrics/day?${params}`)
}
