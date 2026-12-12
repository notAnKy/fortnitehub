import type { VercelRequest, VercelResponse } from '@vercel/node'
import { EPIC_MODES, POPULAR_ISLANDS } from './_popularIslands.js'
import type { TrackedIsland } from './_popularIslands.js'

// GET /api/live
// Live Fortnite player numbers, built from Epic's public Ecosystem API (no key):
//  - totals: players in all tracked modes + islands right now, 24h and 7-day peaks
//  - chart lines: last hour (10-minute points), last 24 hours and last 7 days (hourly)
//  - tables: Epic modes, top islands, top creators
// Epic has no "everything" number, so totals cover Epic's own modes plus the ~40
// most played islands we track (see scripts/update-popular-islands.mjs).
// Cached on Vercel's CDN for 10 minutes: Epic is asked ~2 requests per tracked
// island every 10 minutes no matter how many people visit.

const API = 'https://api.fortnite.com/ecosystem/v1'
const CONCURRENCY = 4
const CACHE_SECONDS = 600
const BR_CODE = 'experience_br'

interface Point { value: number | null; timestamp: string }
interface Tracked extends TrackedIsland { kind: 'epic' | 'island' }
interface Fetched extends Tracked { minute: Point[]; hour: Point[] }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

const peakSeries = async (url: string): Promise<Point[]> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(500 * attempt)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8_000) })
      if (res.status === 404) return []
      if (res.ok) {
        const data = await res.json() as { peakCCU?: Point[] }
        return data.peakCCU ?? []
      }
    } catch { /* retry */ }
  }
  return []
}

const latestValue = (points: Point[]) => {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].value != null) return points[i].value
  return null
}

const maxValue = (points: Point[]) => {
  const v = points.map(p => p.value).filter((x): x is number => x != null)
  return v.length ? Math.max(...v) : null
}

// Adds the islands' series together per timestamp. Trailing points that most
// islands haven't reported yet (the hour/10 minutes still in progress) are
// dropped, so the line doesn't dip at the end.
const sumSeries = (series: Point[][]): { t: string; v: number }[] => {
  const totals = new Map<string, { v: number; n: number }>()
  for (const points of series) {
    for (const p of points) {
      if (p.value == null) continue
      const cur = totals.get(p.timestamp) ?? { v: 0, n: 0 }
      cur.v += p.value
      cur.n++
      totals.set(p.timestamp, cur)
    }
  }
  const rows = [...totals.entries()].sort(([a], [b]) => a.localeCompare(b))
  const maxN = Math.max(0, ...rows.map(([, x]) => x.n))
  while (rows.length && rows[rows.length - 1][1].n < maxN * 0.85) rows.pop()
  return rows.map(([t, x]) => ({ t, v: x.v }))
}

// Join the total line and the Battle Royale line on the same timestamps.
const combine = (total: { t: string; v: number }[], br: Point[]) => {
  const brByTime = new Map(br.map(p => [p.timestamp, p.value]))
  return total.map(({ t, v }) => ({ t, total: v, br: brByTime.get(t) ?? null }))
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Hourly data from 7 days back at 00:00 UTC (the furthest Epic allows).
  const from = new Date()
  from.setUTCDate(from.getUTCDate() - 7)
  from.setUTCHours(0, 0, 0, 0)
  const fromParam = encodeURIComponent(from.toISOString())

  const tracked: Tracked[] = [
    ...EPIC_MODES.map(i => ({ ...i, kind: 'epic' as const })),
    ...POPULAR_ISLANDS.map(i => ({ ...i, kind: 'island' as const })),
  ]

  const fetched: Fetched[] = []
  for (let i = 0; i < tracked.length; i += CONCURRENCY) {
    const batch = tracked.slice(i, i + CONCURRENCY)
    const results = await Promise.all(batch.map(async island => ({
      ...island,
      minute: await peakSeries(`${API}/islands/${encodeURIComponent(island.code)}/metrics/minute`),
      hour: await peakSeries(`${API}/islands/${encodeURIComponent(island.code)}/metrics/hour?from=${fromParam}`),
    })))
    fetched.push(...results)
  }

  const answered = fetched.filter(f => f.minute.length || f.hour.length)
  if (answered.length === 0) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'Epic player data is unavailable right now' })
  }

  // Per mode / island: "now" from the 10-minute data, falling back to hourly.
  const dayAgo = Date.now() - 24 * 3600 * 1000
  const rows = answered.map(f => ({
    code: f.code,
    title: f.title,
    creator: f.creator,
    kind: f.kind,
    now: latestValue(f.minute) ?? latestValue(f.hour),
    peak24: maxValue(f.hour.filter(p => new Date(p.timestamp).getTime() >= dayAgo)),
  }))
  const byNow = (a: { now: number | null }, b: { now: number | null }) => (b.now ?? -1) - (a.now ?? -1)

  const epicModes = rows.filter(r => r.kind === 'epic' && r.now != null).sort(byNow)
  const islands = rows.filter(r => r.kind === 'island' && r.now != null).sort(byNow)

  // Creators: everyone's tracked islands added up (Epic counts as one creator).
  const creatorMap = new Map<string, { creator: string; now: number; islands: number }>()
  for (const r of rows) {
    if (r.now == null) continue
    const key = r.kind === 'epic' ? 'epic' : r.creator
    const c = creatorMap.get(key) ?? { creator: key, now: 0, islands: 0 }
    c.now += r.now
    c.islands++
    creatorMap.set(key, c)
  }
  const creators = [...creatorMap.values()].sort((a, b) => b.now - a.now)

  // Chart lines.
  const minuteTotal = sumSeries(answered.map(f => f.minute))
  const hourTotal = sumSeries(answered.map(f => f.hour))
  const br = answered.find(f => f.code === BR_CODE)
  const week = combine(hourTotal, br?.hour ?? [])
  const day = week.filter(p => new Date(p.t).getTime() >= dayAgo - 3600 * 1000)
  const hour = combine(minuteTotal, br?.minute ?? [])

  const nowTotal = hour.length ? hour[hour.length - 1].total : (week.length ? week[week.length - 1].total : null)

  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_SECONDS}`)
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    tracked: { epicModes: EPIC_MODES.length, islands: POPULAR_ISLANDS.length },
    totals: {
      now: nowTotal,
      peak24h: day.length ? Math.max(...day.map(p => p.total)) : null,
      peak7d: week.length ? Math.max(...week.map(p => p.total)) : null,
      battleRoyaleNow: br ? latestValue(br.minute) ?? latestValue(br.hour) : null,
    },
    series: { hour, day, week },
    epicModes,
    islands,
    creators: creators.slice(0, 10),
  })
}
