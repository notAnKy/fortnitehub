import type {
  AllCosmetics,
  NewCosmetics,
  NewsData,
  PlayerStats,
  Playlist,
  ShopEntry,
} from '../types/fortnite'
import type { MapData } from '../lib/map'

// Every fortnite-api response (and every proxy error) has this outer shape.
// `data` is left as unknown here; each function below says what it contains.
interface ApiResponse {
  status?: number
  data?: unknown
  error?: string
  message?: string
}

const buildUrl = (
  path: string,
  params?: Record<string, string>
): string => {
  const url = new URL('/api/proxy', window.location.origin)

  url.searchParams.set('path', path)

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, value)
    })
  }

  return url.toString()
}

const fetchFN = async (
  path: string,
  params?: Record<string, string>
) => {
  const url = buildUrl(path, params)

  const res = await fetch(url)

  let data: ApiResponse

  try {
    data = await res.json()
  } catch {
    throw new Error(`Invalid response from server (${res.status})`)
  }

  if (!res.ok) {
    throw new Error(
      data?.error ??
        data?.message ??
        `Fortnite API request failed with status ${res.status}`
    )
  }

  return data
}

export const getItemShop = async () => {
  const data = await fetchFN('v2/shop')
  return data.data as { hash: string; date: string; entries?: ShopEntry[] }
}

export const getMap = async () => {
  const data = await fetchFN('v1/map')
  return data.data as MapData
}

export const getNewCosmetics = async () => {
  const data = await fetchFN('v2/cosmetics/new')
  return data.data as NewCosmetics
}

// The full cosmetics list (~21 MB) is too big for Vercel's CDN to cache, so
// going through /api/proxy cost a function run and ~2.4 s on every visit.
// It needs no API key and fortnite-api.com allows browser requests (CORS), so
// fetch it directly. If anything goes wrong, fall back to the proxy as before.
const COSMETICS_DIRECT_URL = 'https://fortnite-api.com/v2/cosmetics'

const fetchCosmeticsDirect = async (): Promise<AllCosmetics> => {
  const res = await fetch(COSMETICS_DIRECT_URL, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`Direct cosmetics request failed (${res.status})`)
  const body = await res.json()
  if (!Array.isArray(body?.data?.br)) throw new Error('Unexpected cosmetics response')
  return body.data as AllCosmetics
}

export const getAllCosmetics = async (): Promise<AllCosmetics> => {
  try {
    return await fetchCosmeticsDirect()
  } catch (err) {
    console.warn('Loading cosmetics directly failed, using the proxy instead:', err)
    const data = await fetchFN('v2/cosmetics')
    return data.data as AllCosmetics
  }
}

export type StatsErrorCode = 'not-found' | 'no-matches' | 'private' | 'failed'

// Error thrown by getPlayerStats, with a code the page can turn into a clear message.
export class StatsError extends Error {
  code: StatsErrorCode
  constructor(code: StatsErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

const classifyStatsError = (message: string): StatsErrorCode => {
  const m = message.toLowerCase()
  if (m.includes('does not exist')) return 'not-found'
  if (m.includes('didnt play') || m.includes("didn't play")) return 'no-matches'
  if (m.includes('public') || m.includes('private')) return 'private'
  return 'failed'
}

// Looks the player up on Epic, PlayStation and Xbox at once and returns the first hit.
// When none match, the most useful reason wins: an account that exists but has no
// matches (or hides its stats) beats "does not exist" on the other platforms.
export const getPlayerStats = async (
  name: string,
  timeWindow: 'season' | 'lifetime' = 'lifetime'
): Promise<{ data: PlayerStats; platform: string }> => {
  const platforms = ['epic', 'psn', 'xbl'] as const

  const results = await Promise.allSettled(
    platforms.map(async accountType => {
      const data = await fetchFN('v2/stats/br/v2', { name, accountType, timeWindow })
      if (data.status !== 200) throw new Error(data.error ?? 'Player not found')
      return { data: data.data as PlayerStats, platform: accountType }
    })
  )

  for (const r of results) {
    if (r.status === 'fulfilled') return r.value
  }

  const codes = results.map(r =>
    r.status === 'rejected'
      ? classifyStatsError(r.reason instanceof Error ? r.reason.message : String(r.reason))
      : 'failed'
  )
  const priority: StatsErrorCode[] = ['no-matches', 'private', 'not-found', 'failed']
  const code = priority.find(c => codes.includes(c)) ?? 'failed'
  throw new StatsError(code, `Stats lookup failed: ${code}`)
}

export const getNews = async () => {
  const data = await fetchFN('v2/news')
  return data.data as NewsData
}

export const getPlaylists = async () => {
  const data = await fetchFN('v1/playlists')
  return data.data as Playlist[]
}
