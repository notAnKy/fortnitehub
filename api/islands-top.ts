import type { VercelRequest, VercelResponse } from '@vercel/node'
import { POPULAR_ISLANDS } from './_popularIslands.js'

// GET /api/islands-top
// Ranks the tracked popular islands by how many people are playing them right
// now, using Epic's public Ecosystem API (no key needed). The answer is cached
// on Vercel's CDN for 10 minutes, so Epic is asked ~6 times an hour no matter
// how many people visit, instead of every visitor's browser asking for 40 islands.

const API = 'https://api.fortnite.com/ecosystem/v1'
const CONCURRENCY = 4
const CACHE_SECONDS = 600

interface Ranked {
  code: string
  title: string
  creator: string
  now: number | null
  peak24: number | null
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

const hourlyPeaks = async (code: string): Promise<(number | null)[] | null> => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${API}/islands/${code}/metrics/hour`, { signal: AbortSignal.timeout(6_000) })
      if (res.ok) {
        const data = await res.json() as { peakCCU?: { value: number | null }[] }
        return (data.peakCCU ?? []).map(p => p.value)
      }
      if (res.status === 404) return null
    } catch { /* retry once */ }
    await sleep(400)
  }
  return null
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const ranked: Ranked[] = []
  for (let i = 0; i < POPULAR_ISLANDS.length; i += CONCURRENCY) {
    const batch = POPULAR_ISLANDS.slice(i, i + CONCURRENCY)
    const peaks = await Promise.all(batch.map(island => hourlyPeaks(island.code)))
    batch.forEach((island, j) => {
      const values = (peaks[j] ?? []).filter((v): v is number => v != null)
      ranked.push({
        ...island,
        now: values.length ? values[values.length - 1] : null,
        peak24: values.length ? Math.max(...values) : null,
      })
    })
  }

  // Busiest right now first; islands Epic returned nothing for go last.
  ranked.sort((a, b) => (b.now ?? -1) - (a.now ?? -1))
  const withData = ranked.filter(r => r.now != null)

  // If Epic didn't answer at all, don't cache an empty list.
  if (withData.length === 0) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'Epic island data is unavailable right now' })
  }

  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_SECONDS}`)
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    tracked: POPULAR_ISLANDS.length,
    islands: withData,
  })
}
