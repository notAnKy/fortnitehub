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

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// Epic sometimes refuses a request for a moment when it's busy (429 or a
// network error). Try up to 3 times with a short pause before giving up.
const getJson = async <T>(url: string): Promise<T> => {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(700 * attempt)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
      if (res.status === 404) throw new IslandNotFoundError('Island not found')
      if (res.ok) return await (res.json() as Promise<T>)
      lastError = new Error(`Island request failed (${res.status})`)
    } catch (e) {
      if (e instanceof IslandNotFoundError) throw e
      lastError = e
    }
  }
  throw lastError
}

export const getIsland = (code: string) =>
  getJson<IslandInfo>(`${BASE}/islands/${encodeURIComponent(code)}`)

// Hourly numbers for the last 7 days (the furthest back Epic allows).
export const getIslandHourly = (code: string) => {
  const from = new Date()
  from.setUTCDate(from.getUTCDate() - 7)
  from.setUTCHours(0, 0, 0, 0)
  const params = new URLSearchParams({ from: from.toISOString() })
  return getJson<IslandMetrics>(`${BASE}/islands/${encodeURIComponent(code)}/metrics/hour?${params}`)
}

// 10-minute numbers for the last hour: the freshest "players now".
export const getIslandRecent = (code: string) =>
  getJson<IslandMetrics>(`${BASE}/islands/${encodeURIComponent(code)}/metrics/minute`)

// Daily numbers for the last 7 days (the furthest back Epic allows).
export const getIslandDaily = (code: string) => {
  const from = new Date()
  from.setUTCDate(from.getUTCDate() - 7)
  from.setUTCHours(0, 0, 0, 0)
  const params = new URLSearchParams({ from: from.toISOString() })
  return getJson<IslandMetrics>(`${BASE}/islands/${encodeURIComponent(code)}/metrics/day?${params}`)
}

// ── Live player numbers (our own cached endpoint, see api/live.ts) ───────────

// online = everyone in Fortnite (lobby included), inMatch = everyone in a match.
export interface LivePoint { t: string; online: number | null; inMatch: number | null }

export interface LiveRow {
  code: string
  title: string
  creator: string
  now: number | null
  peak24: number | null
}

export interface LiveCreator { creator: string; now: number; islands: number }

export interface LiveTotals {
  updatedAt: string
  totals: { online: number | null; inMatch: number | null; peak24h: number | null; peak7d: number | null }
  series: { hour: LivePoint[]; day: LivePoint[]; week: LivePoint[] }
}

export interface LiveTables {
  updatedAt: string
  tracked: { epicModes: number; islands: number }
  epicModes: LiveRow[]
  islands: LiveRow[]
  creators: LiveCreator[]
}

const getLivePart = async <T>(part: 'totals' | 'tables'): Promise<T> => {
  const res = await fetch(`/api/live?part=${part}`, { signal: AbortSignal.timeout(45_000) })
  if (!res.ok) throw new Error(`Live ${part} request failed (${res.status})`)
  return res.json() as Promise<T>
}

// Whole-game numbers and chart: fast (~1 second).
export const getLiveTotals = () => getLivePart<LiveTotals>('totals')
// Epic modes, top islands and top creators: slower (~12 seconds uncached).
export const getLiveTables = () => getLivePart<LiveTables>('tables')

// ── Genre rankings (Epic re-ranks every genre each hour) ─────────────────────

export interface Genre { slug: string; name: string }

export interface GenreIsland {
  rank: number
  code: string
  title: string
  creator: string
  now: number | null
  peak24: number | null
}

export interface GenreTop {
  slug: string
  updatedAt: string
  snapshot: string | null
  total: number | null
  islands: GenreIsland[]
}

export interface IslandGenreRank { genreSlug: string; genre: string; rank: number }

const getOwnJson = async <T>(url: string): Promise<T> => {
  const res = await fetch(url, { signal: AbortSignal.timeout(45_000) })
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return res.json() as Promise<T>
}

// Our cached endpoint (api/genres.ts).
export const getGenres = () => getOwnJson<{ genres: Genre[] }>('/api/genres').then(d => d.genres)
export const getGenreTop = (slug: string) => getOwnJson<GenreTop>(`/api/genres?slug=${encodeURIComponent(slug)}`)

// An island's current place in each of its genres, straight from Epic.
export const getIslandRankings = async (code: string): Promise<IslandGenreRank[]> => {
  const data = await getJson<{ data?: { genres?: IslandGenreRank[] }[] }>(
    `${BASE}/islands/${encodeURIComponent(code)}/rankings`,
  )
  return data.data?.[0]?.genres ?? []
}
