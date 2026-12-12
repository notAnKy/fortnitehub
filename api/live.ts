import type { VercelRequest, VercelResponse } from '@vercel/node'
import { EPIC_MODES, POPULAR_ISLANDS } from './_popularIslands.js'
import type { TrackedIsland } from './_popularIslands.js'

// GET /api/live?part=totals   fast (~1s): whole-game totals + chart
// GET /api/live?part=tables   slower (~12s): Epic modes, top islands, top creators
// GET /api/live               both together
// Live Fortnite player numbers from Epic's public Ecosystem API (no key):
//  - totals + chart: Epic's own whole-game numbers (/metrics/...):
//      online   = everyone in Fortnite, lobby included (inClientPeakCCU)
//      inMatch  = everyone in a match (inMatchPeakCCU)
//    These are the same numbers fortnite.gg and fortnitetracker show.
//  - tables: Epic modes, top islands and top creators, from the modes and ~40
//    popular islands we track (see scripts/update-popular-islands.mjs).
// Cached on Vercel's CDN for 10 minutes, so Epic is asked the same few requests
// every 10 minutes no matter how many people visit.

const API = 'https://api.fortnite.com/ecosystem/v1'
const CONCURRENCY = 4
const CACHE_SECONDS = 600

interface Point { value: number | null; timestamp: string }
interface Tracked extends TrackedIsland { kind: 'epic' | 'island' }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

const getJson = async <T>(url: string): Promise<T | null> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(500 * attempt)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8_000) })
      if (res.status === 404) return null
      if (res.ok) return await res.json() as T
    } catch { /* retry */ }
  }
  return null
}

const latestValue = (points: Point[] = []) => {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].value != null) return points[i].value
  return null
}

const maxValue = (points: Point[] = []) => {
  const v = points.map(p => p.value).filter((x): x is number => x != null)
  return v.length ? Math.max(...v) : null
}

interface EcosystemMetrics { inMatchPeakCCU?: Point[]; inClientPeakCCU?: Point[] }

// Join the two whole-game series on their timestamps, dropping the bucket
// that's still empty (the 10 minutes / hour in progress).
const toSeries = (m: EcosystemMetrics | null) => {
  if (!m) return []
  const online = new Map((m.inClientPeakCCU ?? []).map(p => [p.timestamp, p.value]))
  return (m.inMatchPeakCCU ?? [])
    .map(p => ({ t: p.timestamp, inMatch: p.value, online: online.get(p.timestamp) ?? null }))
    .filter(p => p.inMatch != null || p.online != null)
}

const sevenDaysAgo = () => {
  // Hourly data from 7 days back at 00:00 UTC (the furthest Epic allows).
  const from = new Date()
  from.setUTCDate(from.getUTCDate() - 7)
  from.setUTCHours(0, 0, 0, 0)
  return encodeURIComponent(from.toISOString())
}

// Whole-game totals and chart lines (2 requests to Epic).
const getTotals = async () => {
  const [minuteTotals, hourTotals] = await Promise.all([
    getJson<EcosystemMetrics>(`${API}/metrics/minute`),
    getJson<EcosystemMetrics>(`${API}/metrics/hour?from=${sevenDaysAgo()}`),
  ])
  const hourSeries = toSeries(minuteTotals)
  const weekSeries = toSeries(hourTotals)
  if (hourSeries.length === 0 && weekSeries.length === 0) return null

  const dayAgo = Date.now() - 25 * 3600 * 1000
  const daySeries = weekSeries.filter(p => new Date(p.t).getTime() >= dayAgo)
  const peak = (series: typeof weekSeries) => {
    const v = series.map(p => p.inMatch).filter((x): x is number => x != null)
    return v.length ? Math.max(...v) : null
  }

  return {
    totals: {
      online: latestValue(minuteTotals?.inClientPeakCCU) ?? latestValue(hourTotals?.inClientPeakCCU),
      inMatch: latestValue(minuteTotals?.inMatchPeakCCU) ?? latestValue(hourTotals?.inMatchPeakCCU),
      peak24h: peak(daySeries),
      peak7d: peak(weekSeries),
    },
    series: { hour: hourSeries, day: daySeries, week: weekSeries },
  }
}

// The modes and islands we track (2 requests each, a few at a time).
const getTables = async () => {
  const tracked: Tracked[] = [
    ...EPIC_MODES.map(i => ({ ...i, kind: 'epic' as const })),
    ...POPULAR_ISLANDS.map(i => ({ ...i, kind: 'island' as const })),
  ]
  const rows = []
  for (let i = 0; i < tracked.length; i += CONCURRENCY) {
    const batch = tracked.slice(i, i + CONCURRENCY)
    rows.push(...await Promise.all(batch.map(async island => {
      const code = encodeURIComponent(island.code)
      const [minute, hour] = await Promise.all([
        getJson<{ peakCCU?: Point[] }>(`${API}/islands/${code}/metrics/minute`),
        getJson<{ peakCCU?: Point[] }>(`${API}/islands/${code}/metrics/hour`), // last 24 hours
      ])
      return {
        code: island.code,
        title: island.title,
        creator: island.creator,
        kind: island.kind,
        now: latestValue(minute?.peakCCU) ?? latestValue(hour?.peakCCU),
        peak24: maxValue(hour?.peakCCU),
      }
    })))
  }

  const withData = rows.filter(r => r.now != null)
  if (withData.length === 0) return null

  const byNow = (a: { now: number | null }, b: { now: number | null }) => (b.now ?? -1) - (a.now ?? -1)

  // Creators: everyone's tracked islands added up (Epic counts as one creator).
  const creatorMap = new Map<string, { creator: string; now: number; islands: number }>()
  for (const r of withData) {
    const key = r.kind === 'epic' ? 'epic' : r.creator
    const c = creatorMap.get(key) ?? { creator: key, now: 0, islands: 0 }
    c.now += r.now ?? 0
    c.islands++
    creatorMap.set(key, c)
  }

  return {
    tracked: { epicModes: EPIC_MODES.length, islands: POPULAR_ISLANDS.length },
    epicModes: withData.filter(r => r.kind === 'epic').sort(byNow),
    islands: withData.filter(r => r.kind === 'island').sort(byNow),
    creators: [...creatorMap.values()].sort((a, b) => b.now - a.now).slice(0, 10),
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const part = req.query.part
  if (part !== undefined && part !== 'totals' && part !== 'tables') {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(400).json({ error: 'part must be "totals" or "tables"' })
  }

  const [totals, tables] = await Promise.all([
    part === 'tables' ? undefined : getTotals(),
    part === 'totals' ? undefined : getTables(),
  ])

  // Fail only if nothing that was asked for came back.
  if (totals === null && tables === null || (part === 'totals' && !totals) || (part === 'tables' && !tables)) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'Epic player data is unavailable right now' })
  }

  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_SECONDS}`)
  return res.status(200).json({ updatedAt: new Date().toISOString(), ...totals, ...tables })
}
