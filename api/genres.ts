import type { VercelRequest, VercelResponse } from '@vercel/node'
import { API, getIslandPlayers, getJson, mapLimited, onlyParams } from './_epic.js'

// GET /api/genres              the list of Epic's island genres (cached 1 day)
// GET /api/genres?slug=horror  Epic's current top 10 islands in that genre, with
//                              titles and player numbers (cached 10 minutes)
// Epic re-ranks every genre each hour. Its ranking is its own (not simply the
// most players), so the order is kept as Epic gives it.

const TOP_N = 10
const CONCURRENCY = 3
const SLUG = /^[a-z0-9-]{2,40}$/

interface Genre { slug: string; displayName: string }
interface RankingPage {
  meta?: { total?: number; snapshot?: string }
  data?: { islandCode: string; rank: number }[]
}
interface IslandInfo { code: string; title?: string; creatorCode?: string }

const cache = (res: VercelResponse, seconds: number) =>
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds}`)

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!onlyParams(req.query, res, ['slug'])) return
  const slug = req.query.slug

  // The genre list.
  if (slug === undefined) {
    const list = await getJson<{ data?: Genre[] }>(`${API}/genres`)
    if (!list?.data?.length) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(502).json({ error: 'Genres are unavailable right now' })
    }
    cache(res, 86_400)
    return res.status(200).json({
      genres: list.data
        .map(g => ({ slug: g.slug, name: g.displayName }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })
  }

  if (typeof slug !== 'string' || !SLUG.test(slug)) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(400).json({ error: 'Invalid genre' })
  }

  // One genre's top islands.
  const page = await getJson<RankingPage>(`${API}/genres/${slug}/rankings?size=${TOP_N}`)
  if (page === null) {
    // Unknown genre (Epic 404) or Epic unreachable: don't cache either for long.
    res.setHeader('Cache-Control', 'no-store')
    return res.status(404).json({ error: 'Genre not found or unavailable' })
  }

  let complete = true
  const islands = await mapLimited(page.data ?? [], CONCURRENCY, async ({ islandCode, rank }) => {
    const [info, players] = await Promise.all([
      getJson<IslandInfo>(`${API}/islands/${encodeURIComponent(islandCode)}`),
      getIslandPlayers(islandCode),
    ])
    if (info === null || players.now == null) complete = false
    return {
      rank,
      code: islandCode,
      title: info?.title ?? islandCode,
      creator: info?.creatorCode ?? '',
      ...players,
    }
  })

  // If Epic turned some requests away, cache only briefly so it heals soon.
  cache(res, complete ? 600 : 60)
  return res.status(200).json({
    slug,
    updatedAt: new Date().toISOString(),
    snapshot: page.meta?.snapshot ?? null,
    total: page.meta?.total ?? null,
    islands,
  })
}
