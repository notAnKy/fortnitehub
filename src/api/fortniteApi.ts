import type {
  AllCosmetics,
  NewCosmetics,
  NewsData,
  PlayerStats,
  Playlist,
} from '../types/fortnite'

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

  let data: any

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
  return data.data
}

export const getMap = async () => {
  const data = await fetchFN('v1/map')
  return data.data
}

export const getNewCosmetics = async () => {
  const data = await fetchFN('v2/cosmetics/new')
  return data.data as NewCosmetics
}

export const getAllCosmetics = async () => {
  const data = await fetchFN('v2/cosmetics')
  return data.data as AllCosmetics
}

export const getPlayerStats = async (
  name: string,
  timeWindow: 'season' | 'lifetime' = 'lifetime'
): Promise<{ data: PlayerStats; platform: string }> => {
  const platforms = ['epic', 'psn', 'xbl'] as const

  const results = await Promise.allSettled(
    platforms.map(async accountType => {
      const data = await fetchFN('v2/stats/br/v2', {
        name,
        accountType,
        timeWindow,
      })

      if (data.status !== 200) {
        throw new Error('Player not found')
      }

      return {
        data: data.data as PlayerStats,
        platform: accountType,
      }
    })
  )

  const found = results.find(
    result => result.status === 'fulfilled'
  ) as
    | PromiseFulfilledResult<{
        data: PlayerStats
        platform: string
      }>
    | undefined

  if (!found) {
    throw new Error('Player not found on any platform')
  }

  return found.value
}

export const getNews = async () => {
  const data = await fetchFN('v2/news')
  return data.data as NewsData
}

export const getPlaylists = async () => {
  const data = await fetchFN('v1/playlists')
  return data.data as Playlist[]
}
