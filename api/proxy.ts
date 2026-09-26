import type { VercelRequest, VercelResponse } from '@vercel/node'

const ALLOWED_ENDPOINTS = new Set([
  'v2/shop',
  'v1/map',
  'v2/cosmetics/new',
  'v2/cosmetics/br',
  'v2/stats/br/v2',
  'v2/news',
  'v1/playlists',
])

const ALLOWED_QUERY_PARAMS: Record<string, Set<string>> = {
  'v2/shop': new Set(),
  'v1/map': new Set(),
  'v2/cosmetics/new': new Set(),
  'v2/cosmetics/br': new Set(),
  'v2/stats/br/v2': new Set(['name', 'accountType', 'timeWindow']),
  'v2/news': new Set(),
  'v1/playlists': new Set(),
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

    const data = await response.json()

    return res.status(response.status).json(data)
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