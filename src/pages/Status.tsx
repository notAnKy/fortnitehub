import { useEffect, useState } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import { getStatus } from '../api/statusApi'
import type { FortniteStatus, StatusEvent } from '../api/statusApi'
import {
  LEVEL_COLOR,
  SERVICE_LABEL,
  eventLevel,
  formatDuration,
  formatWhen,
  history,
  isActive,
  isUpcoming,
  overall,
  serviceLevel,
  timeAgo,
} from '../lib/status'
import type { HistoryRange, Level } from '../lib/status'

const CONTAINER = 'max-w-6xl mx-auto px-4 sm:px-8'
const REFRESH_MS = 60_000
const GREY = '#8b8d98'

const RANGES = [['24h', '24H'], ['7d', '7D'], ['30d', '30D'], ['90d', '90D']] as const

const LEVEL_TAG: Record<Level, string> = {
  ok: 'Info',
  maintenance: 'Maintenance',
  minor: 'Minor issue',
  major: 'Major outage',
}

// ── Pieces ───────────────────────────────────────────────────────────────────

const Card = ({ title, value, color, rows }: {
  title: string
  value: string
  color: string
  rows: [string, React.ReactNode][]
}) => (
  <section className="flex flex-col rounded-xl border border-white/8 bg-[#17181d] p-5">
    <p className="font-display text-sm font-bold uppercase tracking-wide text-white/50">{title}</p>
    <p className="mt-1 flex items-center gap-2.5 font-display text-4xl font-extrabold uppercase leading-none" style={{ color }}>
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
      {value}
    </p>
    {rows.length > 0 && (
      <dl className="mt-4 space-y-2 border-t border-white/6 pt-3 text-sm">
        {rows.map(([label, content]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="shrink-0 text-white/45">{label}</dt>
            <dd className="text-right font-semibold text-white/85">{content}</dd>
          </div>
        ))}
      </dl>
    )}
  </section>
)

const When = ({ iso }: { iso: string }) => (
  <>
    {formatWhen(iso)} <span className="font-normal text-white/40">· {timeAgo(iso)}</span>
  </>
)

const EventCard = ({ event }: { event: StatusEvent }) => {
  const [open, setOpen] = useState(false)
  const level = eventLevel(event)
  const color = level === 'ok' ? GREY : LEVEL_COLOR[level]
  const live = isActive(event)
  const upcoming = isUpcoming(event)
  const latest = event.updates[0]

  return (
    <li className="rounded-xl border border-white/8 bg-[#17181d] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md px-2 py-0.5 text-xs font-bold" style={{ background: `${color}26`, color }}>
          {LEVEL_TAG[level]}
        </span>
        {live && <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-black">Happening now</span>}
        {upcoming && <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs font-bold text-white/80">Scheduled</span>}
        <span className="ml-auto text-xs text-white/45">
          {formatWhen(event.start)}
          {!upcoming && ` · ${formatDuration(event.start, live ? null : event.end)}${live ? ' so far' : ''}`}
        </span>
      </div>
      <h3 className="mt-2 font-display text-xl font-extrabold uppercase leading-tight">{event.name}</h3>
      {event.services.length > 0 && (
        <p className="mt-1 text-xs text-white/45">Affected: {event.services.join(', ')}</p>
      )}
      {latest && (
        <p className="mt-2 text-sm leading-relaxed text-white/70">
          <span className="font-semibold capitalize text-white/90">{latest.status.replace(/_/g, ' ')}:</span> {latest.body}
        </p>
      )}
      {event.updates.length > 1 && (
        <>
          <button type="button" onClick={() => setOpen(v => !v)} className="mt-2 text-xs font-bold text-white/50 hover:text-white">
            {open ? 'Hide updates' : `Show all ${event.updates.length} updates`}
          </button>
          {open && (
            <ol className="mt-2 space-y-2 border-l border-white/10 pl-3">
              {event.updates.slice(1).map(u => (
                <li key={u.at} className="text-sm text-white/60">
                  <span className="text-xs text-white/40">{formatWhen(u.at)}</span>{' '}
                  <span className="font-semibold capitalize text-white/80">{u.status.replace(/_/g, ' ')}:</span> {u.body}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </li>
  )
}

const History = ({ data }: { data: FortniteStatus }) => {
  const [range, setRange] = useState<HistoryRange>('7d')
  const { bars, uptime, events } = history(data.events, range)
  const shown = events.filter(e => eventLevel(e) !== 'ok')

  return (
    <>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-extrabold uppercase leading-none">History</h2>
        <div className="flex gap-1.5">
          {RANGES.map(([value, text]) => (
            <button
              key={value}
              type="button"
              onClick={() => setRange(value)}
              className={`rounded-lg px-3 py-1.5 font-display text-sm font-extrabold uppercase transition-colors ${
                range === value ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      <section className="mt-3 rounded-xl border border-white/8 bg-[#17181d] p-5">
        <p className="text-sm text-white/60">
          <span className="font-bold text-white">{(uptime * 100).toFixed(uptime > 0.9995 ? 0 : 1)}%</span> uptime
        </p>
        <div className="mt-3 flex h-10 gap-px sm:gap-0.5" role="img" aria-label={`Fortnite uptime ${(uptime * 100).toFixed(1)}%`}>
          {bars.map(bar => (
            <div
              key={bar.start}
              className="min-w-0 flex-1 rounded-[2px] transition-opacity hover:opacity-70"
              style={{ background: LEVEL_COLOR[bar.level] }}
              title={`${formatWhen(new Date(bar.start).toISOString())} – ${formatWhen(new Date(bar.end).toISOString())}${
                bar.events.length ? `\n${bar.events.map(e => e.name).join('\n')}` : '\nNo problems reported'}`}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs text-white/40">
          <span>{RANGES.find(([v]) => v === range)?.[1].replace('H', ' hours').replace('D', ' days')} ago</span>
          <span>Now</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/55">
          {(['ok', 'maintenance', 'minor', 'major'] as Level[]).map(l => (
            <span key={l} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: LEVEL_COLOR[l] }} />
              {l === 'ok' ? 'No problems' : LEVEL_TAG[l]}
            </span>
          ))}
        </div>
      </section>

      <h2 className="mt-10 font-display text-3xl font-extrabold uppercase leading-none">
        Events <span className="text-white/35">{shown.length}</span>
      </h2>
      {shown.length === 0 ? (
        <p className="mt-3 rounded-xl border border-white/8 bg-[#17181d] py-10 text-center text-sm text-white/45">
          No outages or downtime in this period.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {shown.map(e => <EventCard key={e.id} event={e} />)}
        </ul>
      )}
    </>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

const Status = () => {
  const [data, setData] = useState<FortniteStatus | null>(null)
  const [failed, setFailed] = useState(false)

  usePageMeta({
    title: 'Is Fortnite Down? Fortnite Server Status Right Now | FNHub',
    description: 'Live Fortnite server status: are the servers up, is there a login queue, when is the next update downtime, and the history of recent outages.',
  })

  // Load now, then every minute while the tab is open. State is only set
  // after each request finishes.
  useEffect(() => {
    const load = () =>
      getStatus()
        .then(d => { setData(d); setFailed(false) })
        .catch(() => setFailed(true))
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  const state = data && overall(data)
  const upcoming = data?.events.filter(e => isUpcoming(e)).sort((a, b) => a.start.localeCompare(b.start))[0]
  const downNow = state?.active.find(e => e.kind === 'maintenance')
  const lastQueue = data?.events.find(e => /queue/i.test(e.name))

  return (
    <div className="min-h-screen bg-[#0e0f13] pb-16 text-white">
      <header className="border-b border-white/6 px-4 pt-7 pb-6 text-center md:pt-9 md:pb-8">
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight md:text-5xl">Fortnite Status</h1>
        <p className="mt-1.5 font-display text-base font-bold uppercase tracking-wide text-[#00d4ff] md:text-lg">
          Is Fortnite down? Servers, login queue and downtime
        </p>
      </header>

      <main className={`${CONTAINER} py-8`}>
        {!data && !failed && (
          <div className="flex h-64 flex-col items-center justify-center gap-4">
            <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-white/10 border-t-white" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Checking Epic's servers</p>
          </div>
        )}

        {!data && failed && (
          <p className="py-16 text-center text-sm text-white/50">
            Couldn't reach Epic's status page. Try again in a moment.
          </p>
        )}

        {data && state && (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Card
                title="Servers"
                value={state.label}
                color={LEVEL_COLOR[state.level]}
                rows={[
                  ['Message', state.message],
                  ...(state.since ? [['Since', <When key="since" iso={state.since} />] as [string, React.ReactNode]] : []),
                ]}
              />
              <Card
                title="Login queue"
                value={!data.queue.known ? 'Unknown' : data.queue.active ? 'On' : 'Off'}
                color={!data.queue.known ? GREY : data.queue.active ? LEVEL_COLOR.minor : GREY}
                rows={[
                  ...(data.queue.active && data.queue.waitSeconds != null
                    ? [['Expected wait', `${Math.max(1, Math.round(data.queue.waitSeconds / 60))} min`] as [string, React.ReactNode]]
                    : []),
                  ...(lastQueue ? [['Last queue', <When key="q" iso={lastQueue.start} />] as [string, React.ReactNode]] : []),
                ]}
              />
              <Card
                title="Downtime"
                value={downNow ? 'Now' : upcoming ? 'Scheduled' : 'None'}
                color={downNow || upcoming ? LEVEL_COLOR.maintenance : GREY}
                rows={downNow
                  ? [['Update', downNow.name], ['Started', <When key="d" iso={downNow.start} />]]
                  : upcoming
                    ? [['Update', upcoming.name], ['Starts', <When key="u" iso={upcoming.start} />]]
                    : []}
              />
            </div>

            <section className="mt-3 rounded-xl border border-white/8 bg-[#17181d] p-5">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-white/50">Services</h2>
              <ul className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {data.services.map(s => {
                  const color = LEVEL_COLOR[serviceLevel(s.status)]
                  return (
                    <li key={s.name} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                        <span className="truncate text-white/85">{s.name}</span>
                      </span>
                      <span className="shrink-0 text-xs font-bold" style={{ color }}>{SERVICE_LABEL[s.status] ?? s.status}</span>
                    </li>
                  )
                })}
              </ul>
            </section>

            <History data={data} />

            <p className="mt-8 text-center text-xs text-white/30">
              From Epic's official status page and login queue. Checked every minute · updated {timeAgo(data.updatedAt)}.
            </p>
          </>
        )}
      </main>
    </div>
  )
}

export default Status
