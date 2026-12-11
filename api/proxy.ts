import type { VercelRequest, VercelResponse } from '@vercel/node'

const ALLOWED_ENDPOINTS = new Set([
  'v2/shop',
  'v1/map',
  'v2/cosmetics/new',
  'v2/cosmetics',
  'v2/stats/br/v2',
  'v2/news',
  'v1/playlists',
])

const ALLOWED_QUERY_PARAMS: Record<string, Set<string>> = {
  'v2/shop': new Set(),
  'v1/map': new Set(),
  'v2/cosmetics/new': new Set(),
  'v2/cosmetics': new Set(),
  'v2/stats/br/v2': new Set(['name', 'accountType', 'timeWindow']),
  'v2/news': new Set(),
  'v1/playlists': new Set(),
}

// How long (seconds) Vercel's CDN may serve a cached copy of each endpoint.
// The shop is special-cased below: it is cached until the next 00:00 UTC reset.
const CDN_CACHE_SECONDS: Record<string, number> = {
  'v1/map': 3600,
  'v1/playlists': 3600,
  'v2/cosmetics': 3600,
  'v2/cosmetics/new': 900,
  'v2/news': 900,
  'v2/stats/br/v2': 300,
}

const secondsUntilShopReset = (): number => {
  const now = new Date()
  const reset = new Date(now)
  reset.setUTCHours(24, 0, 0, 0)
  // Never cache for less than a minute; the reset boundary itself is fuzzy.
  return Math.max(60, Math.floor((reset.getTime() - now.getTime()) / 1000))
}

const getCacheControl = (path: string): string => {
  if (path === 'v2/shop') {
    // Short stale window so an old shop is not served long after reset.
    return `public, max-age=0, s-maxage=${secondsUntilShopReset()}, stale-while-revalidate=60`
  }
  const seconds = CDN_CACHE_SECONDS[path] ?? 0
  if (!seconds) return 'no-store'
  return `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds}`
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.FORTNITE_API_KEY

  if (!apiKey) {
    console.error('FORTNITE_API_KEY is not configured')
    return res.status(500).json({ error: 'Server configuration error' })
  }

  const pathParam = req.query.path

  if (!pathParam || typeof pathParam !== 'string') {
    return res.status(400).json({ error: 'Missing path parameter' })
  }

  if (!ALLOWED_ENDPOINTS.has(pathParam)) {
    return res.status(403).json({ error: 'Endpoint not allowed' })
  }

  const allowedParams = ALLOWED_QUERY_PARAMS[pathParam]

  const targetUrl = new URL(`https://fortnite-api.com/${pathParam}`)

  for (const [key, value] of Object.entries(req.query)) {
    if (key === 'path') continue

    if (!allowedParams.has(key)) {
      return res.status(400).json({
        error: `Query parameter not allowed: ${key}`,
      })
    }

    if (typeof value !== 'string') {
      return res.status(400).json({
        error: `Invalid query parameter: ${key}`,
      })
    }

    targetUrl.searchParams.set(key, value)
  }

  try {
    const response = await fetch(targetUrl, {
      headers: {
        Authorization: apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
    })

    const contentType = response.headers.get('content-type')

    if (!contentType?.includes('application/json')) {
      console.error(
        `Fortnite API returned unexpected content type: ${contentType}`
      )

      return res.status(502).json({
        error: 'Unexpected response from Fortnite API',
      })
    }

    // Pass the JSON through as text: parsing and re-serialising it would only
    // cost time and memory (the full cosmetics list is ~21 MB).
    const body = await response.text()

    // Only cache successful responses; errors (e.g. player not found) must not stick.
    res.setHeader(
      'Cache-Control',
      response.ok ? getCacheControl(pathParam) : 'no-store'
    )
    res.setHeader('Content-Type', 'application/json; charset=utf-8')

    return res.status(response.status).send(body)
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return res.status(504).json({
        error: 'Fortnite API request timed out',
      })
    }

    console.error('Fortnite API request failed:', error)

    return res.status(502).json({
      error: 'Failed to contact Fortnite API',
    })
  }
}