// Turning Epic's status data into what the Status page shows. Free of React.
import type { FortniteStatus, StatusEvent } from '../api/statusApi'

export type Level = 'ok' | 'maintenance' | 'minor' | 'major'

export const LEVEL_COLOR: Record<Level, string> = {
  ok: '#22c55e',
  maintenance: '#38bdf8',
  minor: '#f59e0b',
  major: '#ef4444',
}

const RANK: Record<Level, number> = { ok: 0, maintenance: 1, minor: 2, major: 3 }
export const worse = (a: Level, b: Level): Level => (RANK[b] > RANK[a] ? b : a)

export const eventLevel = (e: StatusEvent): Level =>
  e.kind === 'maintenance' ? 'maintenance'
    : e.impact === 'major' || e.impact === 'critical' ? 'major'
      : e.impact === 'minor' ? 'minor'
        : 'ok'

const DONE = new Set(['resolved', 'postmortem', 'completed'])

// Is this event happening right now?
export const isActive = (e: StatusEvent, now = Date.now()) =>
  !DONE.has(e.status) && e.status !== 'scheduled' && new Date(e.start).getTime() <= now

export const isUpcoming = (e: StatusEvent, now = Date.now()) =>
  e.kind === 'maintenance' && e.status === 'scheduled' && new Date(e.start).getTime() > now

const SERVICE_LEVEL: Record<string, Level> = {
  operational: 'ok',
  under_maintenance: 'maintenance',
  degraded_performance: 'minor',
  partial_outage: 'minor',
  major_outage: 'major',
}

export const SERVICE_LABEL: Record<string, string> = {
  operational: 'Operational',
  under_maintenance: 'Maintenance',
  degraded_performance: 'Degraded',
  partial_outage: 'Partial outage',
  major_outage: 'Major outage',
}

export const serviceLevel = (status: string): Level => SERVICE_LEVEL[status] ?? 'ok'

// The overall state shown on the Servers card.
export const overall = (data: FortniteStatus) => {
  const active = data.events.filter(e => isActive(e))
  let level: Level = 'ok'
  for (const e of active) level = worse(level, eventLevel(e))
  for (const s of data.services) level = worse(level, serviceLevel(s.status))

  // "Since": when the current problem started, or when the last one ended.
  const since = active.length
    ? active.map(e => e.start).sort()[0]
    : data.events.map(e => e.end).filter((t): t is string => !!t && new Date(t).getTime() <= Date.now()).sort().pop() ?? null

  const label = { ok: 'Online', maintenance: 'Maintenance', minor: 'Issues', major: 'Down' }[level]
  const message = active[0]?.name ?? (level === 'ok' ? 'Fortnite is online' : 'Some Fortnite services have problems')
  return { level, label, since, message, active }
}

// ── History bars ─────────────────────────────────────────────────────────────

export type HistoryRange = '24h' | '7d' | '30d' | '90d'

const HOUR = 3600 * 1000
const RANGES: Record<HistoryRange, { span: number; buckets: number }> = {
  '24h': { span: 24 * HOUR, buckets: 24 },
  '7d':  { span: 7 * 24 * HOUR, buckets: 56 },
  '30d': { span: 30 * 24 * HOUR, buckets: 30 },
  '90d': { span: 90 * 24 * HOUR, buckets: 90 },
}

const endOf = (e: StatusEvent, now: number) =>
  e.end ? Math.min(new Date(e.end).getTime(), now) : now

export interface Bar { start: number; end: number; level: Level; events: StatusEvent[] }

// Splits the range into bars, each coloured by the worst event touching it,
// and works out uptime: the share of time without maintenance or a major outage.
export const history = (events: StatusEvent[], range: HistoryRange, now = Date.now()) => {
  const { span, buckets } = RANGES[range]
  const from = now - span
  const size = span / buckets

  const relevant = events.filter(e =>
    eventLevel(e) !== 'ok' && !isUpcoming(e, now) &&
    new Date(e.start).getTime() < now && endOf(e, now) > from)

  const bars: Bar[] = Array.from({ length: buckets }, (_, i) => {
    const start = from + i * size
    const end = start + size
    const touching = relevant.filter(e => new Date(e.start).getTime() < end && endOf(e, now) > start)
    return { start, end, level: touching.reduce<Level>((l, e) => worse(l, eventLevel(e)), 'ok'), events: touching }
  })

  // Merge the down periods so overlapping events aren't counted twice.
  const down = relevant
    .filter(e => eventLevel(e) === 'major' || eventLevel(e) === 'maintenance')
    .map(e => [Math.max(new Date(e.start).getTime(), from), endOf(e, now)] as [number, number])
    .sort((a, b) => a[0] - b[0])
  let downTime = 0
  let cursor = from
  for (const [s, e] of down) {
    const start = Math.max(s, cursor)
    if (e > start) { downTime += e - start; cursor = e }
  }

  return { bars, uptime: 1 - downTime / span, events: relevant }
}

// ── Time text ────────────────────────────────────────────────────────────────

export const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export const timeAgo = (iso: string, now = Date.now()) => {
  const diff = now - new Date(iso).getTime()
  const future = diff < 0
  const m = Math.round(Math.abs(diff) / 60_000)
  const text = m < 1 ? 'just now'
    : m < 60 ? `${m} min`
      : m < 48 * 60 ? `${Math.floor(m / 60)} h`
        : `${Math.floor(m / 1440)} days`
  return m < 1 ? text : future ? `in ${text}` : `${text} ago`
}

export const formatDuration = (startIso: string, endIso: string | null, now = Date.now()) => {
  const ms = (endIso ? new Date(endIso).getTime() : now) - new Date(startIso).getTime()
  const m = Math.max(1, Math.round(ms / 60_000))
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}
