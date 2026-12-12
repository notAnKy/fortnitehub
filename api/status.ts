import type { VercelRequest, VercelResponse } from '@vercel/node'
import { onlyParams } from './_epic.js'

// GET /api/status
// Fortnite server status from Epic's public sources (no key):
//  - status.epicgames.com (Atlassian Statuspage): Fortnite's services, current
//    and past incidents, scheduled and past maintenance
//  - Epic's login waiting room: answers 204 when there's no queue
// Cached on Vercel for 60 seconds so outages show up quickly.

const STATUS = 'https://status.epicgames.com/api/v2'
const WAITING_ROOM = 'https://fortnitewaitingroom-public-service-prod.ol.epicgames.com/waitingroom/api/waitingroom'
const CACHE_SECONDS = 60

interface Component { id: string; name: string; status: string; group_id: string | null; group?: boolean; components?: string[] }
interface Update { status: string; body: string; created_at: string }
interface Incident {
  id: string
  name: string
  status: string
  impact: string
  started_at?: string | null
  created_at: string
  resolved_at: string | null
  shortlink?: string
  components: Component[]
  incident_updates: Update[]
}
interface Maintenance extends Incident { scheduled_for: string; scheduled_until: string }

const getJson = async <T>(url: string): Promise<T | null> => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8_000) })
      if (res.ok) return await res.json() as T
    } catch { /* retry */ }
  }
  return null
}

// Login queue: 204 = no queue. During a queue Epic returns JSON with the wait
// time (in seconds) under one of a few names.
const getQueue = async () => {
  try {
    const res = await fetch(WAITING_ROOM, { signal: AbortSignal.timeout(8_000) })
    if (res.status === 204) return { known: true, active: false, waitSeconds: null }
    if (!res.ok) return { known: false, active: false, waitSeconds: null }
    const body = await res.json().catch(() => ({})) as Record<string, unknown>
    const wait = [body.expectedWait, body.retryTime].find(v => typeof v === 'number') as number | undefined
    return { known: true, active: true, waitSeconds: wait ?? null }
  } catch {
    return { known: false, active: false, waitSeconds: null }
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!onlyParams(req.query, res, [])) return

  const [summary, incidents, maintenances, queue] = await Promise.all([
    getJson<{ components: Component[] }>(`${STATUS}/summary.json`),
    getJson<{ incidents: Incident[] }>(`${STATUS}/incidents.json`),
    getJson<{ scheduled_maintenances: Maintenance[] }>(`${STATUS}/scheduled-maintenances.json`),
    getQueue(),
  ])

  const group = summary?.components.find(c => c.group && c.name === 'Fortnite')
  if (!summary || !group) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: "Epic's status page is unavailable right now" })
  }

  const isFortnite = (item: Incident) => item.components.some(c => c.group_id === group.id)
  const updates = (item: Incident) =>
    item.incident_updates.slice(0, 6).map(u => ({ status: u.status, body: u.body, at: u.created_at }))

  const services = summary.components
    .filter(c => c.group_id === group.id)
    .map(c => ({ name: c.name, status: c.status }))

  const events = (incidents?.incidents ?? []).filter(isFortnite).map(i => ({
    id: i.id,
    kind: 'incident' as const,
    name: i.name,
    impact: i.impact,
    status: i.status,
    start: i.started_at ?? i.created_at,
    end: i.resolved_at,
    link: i.shortlink ?? null,
    services: [...new Set(i.components.filter(c => c.group_id === group.id).map(c => c.name))],
    updates: updates(i),
  }))

  const maintenance = (maintenances?.scheduled_maintenances ?? []).filter(isFortnite).map(m => ({
    id: m.id,
    kind: 'maintenance' as const,
    name: m.name,
    impact: 'maintenance',
    status: m.status, // scheduled, in_progress, verifying, completed
    start: m.scheduled_for,
    end: m.status === 'completed' ? (m.resolved_at ?? m.scheduled_until) : m.scheduled_until,
    link: m.shortlink ?? null,
    services: [...new Set(m.components.filter(c => c.group_id === group.id).map(c => c.name))],
    updates: updates(m),
  }))

  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_SECONDS}`)
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    services,
    queue,
    // Newest first. Epic's feeds hold the latest 50 of each.
    events: [...events, ...maintenance].sort((a, b) => b.start.localeCompare(a.start)),
  })
}
