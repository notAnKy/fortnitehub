// Shared helpers for Epic's public Fortnite Ecosystem API (no key needed).
// The "_" prefix keeps Vercel from turning this file into an endpoint.

export const API = 'https://api.fortnite.com/ecosystem/v1'

export interface Point { value: number | null; timestamp: string }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// GET a JSON document from Epic. Returns null for 404s, and after 4 failed
// tries (Epic sometimes refuses a request for a moment when busy).
export const getJson = async <T>(url: string): Promise<T | null> => {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await sleep(700 * attempt)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8_000) })
      if (res.status === 404) return null
      if (res.ok) return await res.json() as T
    } catch { /* retry */ }
  }
  return null
}

export const latestValue = (points: Point[] = []) => {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].value != null) return points[i].value
  return null
}

export const maxValue = (points: Point[] = []) => {
  const v = points.map(p => p.value).filter((x): x is number => x != null)
  return v.length ? Math.max(...v) : null
}

// Runs `fn` over `items`, `limit` at a time, keeping the order.
export const mapLimited = async <T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = []
  for (let i = 0; i < items.length; i += limit) {
    out.push(...await Promise.all(items.slice(i, i + limit).map(fn)))
  }
  return out
}

// Players now (10-minute data) and 24-hour peak (hourly data) for one island.
export const getIslandPlayers = async (code: string) => {
  const c = encodeURIComponent(code)
  const [minute, hour] = await Promise.all([
    getJson<{ peakCCU?: Point[] }>(`${API}/islands/${c}/metrics/minute?metrics=peakCCU`),
    getJson<{ peakCCU?: Point[] }>(`${API}/islands/${c}/metrics/hour?metrics=peakCCU`), // last 24 hours
  ])
  return {
    now: latestValue(minute?.peakCCU) ?? latestValue(hour?.peakCCU),
    peak24: maxValue(hour?.peakCCU),
  }
}

// Vercel caches each distinct URL separately, so junk like `?x=1`, `?x=2`
// would skip the cache and make us call Epic again every time. Endpoints
// accept only the parameters they use, each at most once; anything else gets
// a 400 (and returns false so the caller stops).
export const onlyParams = (
  query: Record<string, string | string[] | undefined>,
  res: { setHeader(name: string, value: string): unknown; status(code: number): { json(body: unknown): unknown } },
  allowed: string[],
): boolean => {
  for (const [key, value] of Object.entries(query)) {
    if (!allowed.includes(key) || Array.isArray(value)) {
      res.setHeader('Cache-Control', 'no-store')
      res.status(400).json({ error: `Query parameter not allowed: ${key}` })
      return false
    }
  }
  return true
}
