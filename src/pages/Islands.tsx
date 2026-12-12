import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { usePageMeta } from '../hooks/usePageMeta'
import {
  IslandNotFoundError,
  getIsland,
  getIslandDaily,
  getIslandHourly,
  getTopIslands,
} from '../api/islandsApi'
import type { IslandInfo, IslandMetrics, MetricPoint, TopIslands } from '../api/islandsApi'
import StatPanel from '../components/ui/StatPanel'
import {
  formatNumber,
  formatPercent,
  latest,
  loadRecent,
  maxOf,
  parseIslandCode,
  saveRecent,
  sumOf,
  values,
} from '../lib/islands'
import type { RecentIsland } from '../lib/islands'

const CONTAINER = 'max-w-370 mx-auto px-4 sm:px-8 lg:px-14'

type Range = 'hour' | 'day'
interface IslandResult { info: IslandInfo; hourly: IslandMetrics; daily: IslandMetrics }

const average = (points?: MetricPoint[]) => {
  const v = values(points)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

// ── Player chart (plain SVG, no chart library) ───────────────────────────────

const W = 640
const H = 220
const PAD = { top: 16, right: 12, bottom: 28, left: 44 }

const PlayerChart = ({ points, range }: { points: MetricPoint[]; range: Range }) => {
  const [hover, setHover] = useState<number | null>(null)
  const data = points.filter(p => p.value != null) as { value: number; timestamp: string }[]

  if (data.length < 2) {
    return <p className="py-12 text-center text-sm text-white/40">Not enough data for this range yet.</p>
  }

  const max = Math.max(...data.map(d => d.value), 1)
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (i / (data.length - 1)) * innerW
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH

  const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(data.length - 1)},${PAD.top + innerH} L${x(0)},${PAD.top + innerH} Z`

  const label = (iso: string) =>
    range === 'hour'
      ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric' })
      : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

  const ticks = [0, Math.floor((data.length - 1) / 2), data.length - 1]
  const h = hover != null ? data[hover] : null

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        onMouseMove={e => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          const i = Math.round(((px - PAD.left) / innerW) * (data.length - 1))
          setHover(Math.min(data.length - 1, Math.max(0, i)))
        }}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label={`Peak players over the last ${range === 'hour' ? '24 hours' : '7 days'}`}
      >
        <defs>
          <linearGradient id="islandArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#00d4ff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Gridlines with values */}
        {[0, 0.5, 1].map(f => (
          <g key={f}>
            <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + innerH * (1 - f)} y2={PAD.top + innerH * (1 - f)} stroke="rgba(255,255,255,0.07)" />
            <text x={PAD.left - 8} y={PAD.top + innerH * (1 - f) + 4} textAnchor="end" fontSize="11" fill="rgba(255,255,255,0.4)">
              {formatNumber(Math.round(max * f))}
            </text>
          </g>
        ))}

        <path d={area} fill="url(#islandArea)" />
        <path d={line} fill="none" stroke="#00d4ff" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />

        {ticks.map(i => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'} fontSize="11" fill="rgba(255,255,255,0.4)">
            {label(data[i].timestamp)}
          </text>
        ))}

        {h && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="rgba(255,255,255,0.25)" />
            <circle cx={x(hover)} cy={y(h.value)} r={5} fill="#00d4ff" stroke="#0e0f13" strokeWidth={2} />
          </g>
        )}
      </svg>

      {h && hover != null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-white/10 bg-[#0e0f13]/95 px-2.5 py-1.5 text-center shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <p className="font-display text-lg font-extrabold leading-none tabular-nums">{formatNumber(h.value)}</p>
          <p className="mt-0.5 text-[11px] text-white/50">
            {range === 'hour'
              ? new Date(h.timestamp).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
              : new Date(h.timestamp).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}
          </p>
        </div>
      )}
    </div>
  )
}

// ── Top islands table ────────────────────────────────────────────────────────

const minutesAgo = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  return m < 1 ? 'just now' : `${m} min ago`
}

const TopIslandsTable = ({
  top, loading, failed, onOpen,
}: {
  top: TopIslands | null
  loading: boolean
  failed: boolean
  onOpen: (code: string) => void
}) => (
  <section className="overflow-hidden rounded-xl border border-white/8 bg-[#17181d]">
    <div className="flex flex-wrap items-end justify-between gap-2 border-b border-white/6 px-4 py-3.5">
      <div>
        <h2 className="font-display text-2xl md:text-3xl font-extrabold uppercase leading-none">Top islands right now</h2>
        <p className="mt-1 text-xs text-white/40">
          {top
            ? `Most popular of the ${top.tracked} islands we track · updated ${minutesAgo(top.updatedAt)}`
            : 'Most popular of the islands we track'}
        </p>
      </div>
      <div className="hidden sm:flex gap-6 pr-1 font-display text-xs font-bold uppercase tracking-wide text-white/45">
        <span className="w-24 text-right">Players now</span>
        <span className="w-24 text-right">24h peak</span>
      </div>
    </div>

    {loading && (
      <div className="flex items-center justify-center gap-3 py-14">
        <div className="w-6 h-6 rounded-full border-2 border-white/10 border-t-white animate-spin" />
        <span className="text-sm text-white/50">Asking Epic for live numbers…</span>
      </div>
    )}

    {failed && !loading && (
      <p className="py-12 text-center text-sm text-white/45">
        Live numbers aren't available right now. You can still search any island code above.
      </p>
    )}

    {top && !loading && (
      <ol>
        {top.islands.slice(0, 10).map((island, i) => (
          <li key={island.code} className="border-b border-white/5 last:border-0">
            <button
              type="button"
              onClick={() => onOpen(island.code)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/4"
            >
              <span className={`w-7 shrink-0 font-display text-xl font-extrabold tabular-nums ${i < 3 ? 'text-[#ffe14d]' : 'text-white/35'}`}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-lg md:text-xl font-extrabold uppercase leading-tight">{island.title}</span>
                <span className="block truncate text-xs text-white/45">by {island.creator} · {island.code}</span>
              </span>
              <span className="w-20 sm:w-24 shrink-0 text-right">
                <span className="block font-display text-lg md:text-xl font-extrabold tabular-nums text-[#4ade80]">{formatNumber(island.now)}</span>
                <span className="block text-[10px] uppercase text-white/35 sm:hidden">now</span>
              </span>
              <span className="hidden sm:block w-24 shrink-0 text-right font-display text-lg md:text-xl font-extrabold tabular-nums text-[#00d4ff]">
                {formatNumber(island.peak24)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    )}
  </section>
)

// ── Page ─────────────────────────────────────────────────────────────────────

const Islands = () => {
  const [params, setParams] = useSearchParams()
  const initialCode = parseIslandCode(params.get('code') ?? '')
  const [query, setQuery] = useState(initialCode ?? '')
  const [loading, setLoading] = useState(!!initialCode)
  const [error, setError] = useState<{ title: string; body: string } | null>(null)
  const [result, setResult] = useState<IslandResult | null>(null)
  const [range, setRange] = useState<Range>('hour')
  const [recent, setRecent] = useState<RecentIsland[]>(loadRecent)
  const requestId = useRef(0)
  const [top, setTop] = useState<TopIslands | null>(null)
  const [topLoading, setTopLoading] = useState(true)
  const [topFailed, setTopFailed] = useState(false)

  // Load the ranking once; state is only set after the request finishes.
  useEffect(() => {
    getTopIslands()
      .then(setTop)
      .catch(() => setTopFailed(true))
      .finally(() => setTopLoading(false))
  }, [])

  const backToTop = () => {
    requestId.current++
    setResult(null)
    setError(null)
    setLoading(false)
    setQuery('')
    setParams({}, { replace: true })
  }

  // State is only set after the awaits, so this is safe to start from an effect.
  const fetchIsland = async (id: number, code: string) => {
    try {
      const [info, hourly, daily] = await Promise.all([getIsland(code), getIslandHourly(code), getIslandDaily(code)])
      if (id !== requestId.current) return
      setResult({ info, hourly, daily })
      setError(null)
      setRecent(prev => saveRecent(prev, { code: info.code, title: info.title ?? info.code }))
    } catch (e: unknown) {
      if (id !== requestId.current) return
      setResult(null)
      setError(
        e instanceof IslandNotFoundError
          ? { title: 'Island not found', body: `No public island with the code ${code}. Check the code, or the island may be private or unpublished.` }
          : { title: "Couldn't load island", body: "Couldn't reach Epic's island service. Try again in a moment." },
      )
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  const open = (code: string) => {
    setQuery(code)
    setParams({ code }, { replace: true })
    setLoading(true)
    setError(null)
    fetchIsland(++requestId.current, code)
  }

  // Load straight away when opened from a link like /islands?code=1234-5678-9012.
  useEffect(() => {
    if (initialCode) fetchIsland(++requestId.current, initialCode)
    // Only on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = () => {
    const code = parseIslandCode(query)
    if (!code) {
      setError({ title: 'Not an island code', body: 'Island codes are 12 digits, like 1234-5678-9012. You can also paste the island\'s fortnite.com link.' })
      setResult(null)
      return
    }
    open(code)
  }

  const info = result?.info
  const hourly = result?.hourly
  const daily = result?.daily
  const lastRetention = [...(daily?.retention ?? [])].reverse().find(r => r.d1 != null || r.d7 != null)

  usePageMeta(info
    ? {
        title: `${info.title ?? info.code} – Fortnite Island Stats & Player Count | FNHub`,
        description: `Player count and stats for the Fortnite island ${info.title ?? ''} (${info.code})${info.creatorCode ? ` by ${info.creatorCode}` : ''}: peak players, plays, minutes played and retention.`,
      }
    : {
        title: 'Fortnite Island Stats – Player Count for Any Map Code | FNHub',
        description: 'Check the player count of any Fortnite Creative or UEFN island: peak players, plays, minutes played and retention, from Epic\'s official data.',
      })

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header + search ── */}
      <header className="px-4 pt-7 pb-6 md:pt-9 md:pb-8 text-center border-b border-white/6">
        <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-none">
          Fortnite Island Stats
        </h1>
        <p className="mt-1.5 font-display text-base md:text-lg font-bold uppercase tracking-wide text-[#00d4ff]">
          Player counts for any Creative or UEFN map
        </p>

        <form className="mx-auto mt-5 flex max-w-xl gap-2" onSubmit={e => { e.preventDefault(); submit() }}>
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Island code, e.g. 1234-5678-9012, or a map link"
            aria-label="Island code"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-lg border border-transparent bg-white/6 px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none focus:border-white/25"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="shrink-0 rounded-lg bg-white px-5 py-2.5 font-display text-base font-extrabold uppercase tracking-wide text-black hover:bg-white/90 disabled:opacity-40"
          >
            {loading ? 'Loading…' : 'Search'}
          </button>
        </form>

        {recent.length > 0 && (
          <div className="mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-1.5">
            <span className="self-center text-xs text-white/40 mr-1">Recently viewed:</span>
            {recent.map(r => (
              <button
                key={r.code}
                type="button"
                onClick={() => open(r.code)}
                className="max-w-56 truncate rounded-lg bg-white/6 px-3 py-1.5 text-xs font-bold text-white/75 hover:bg-white/10 hover:text-white"
                title={r.code}
              >
                {r.title}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className={`${CONTAINER} py-8`}>
        {loading && !result && (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Loading island</p>
          </div>
        )}

        {error && !loading && (
          <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-2 py-16 text-center">
            <p className="font-display text-3xl font-extrabold uppercase">{error.title}</p>
            <p className="text-sm text-white/55">{error.body}</p>
          </div>
        )}

        {!result && !loading && (
          <TopIslandsTable top={top} loading={topLoading} failed={topFailed} onOpen={open} />
        )}

        {!result && !loading && !error && (
          <div className="mx-auto max-w-xl py-10 text-center text-sm leading-relaxed text-white/45">
            <p>
              Paste the code of any public Creative or UEFN island to see how many people play it:
              peak players, plays, minutes played and how many come back the next day.
            </p>
            <p className="mt-3">
              You'll find the code in Fortnite on the island's page, or in its link on fortnite.com.
              Data comes straight from Epic and covers up to the last 7 days.
            </p>
          </div>
        )}

        {result && info && hourly && daily && (
          <div className={`space-y-3 transition-opacity ${loading ? 'opacity-50' : ''}`}>
            <button
              type="button"
              onClick={backToTop}
              className="rounded-lg bg-white/6 px-3.5 py-2 font-display text-sm font-bold uppercase tracking-wide text-white/80 hover:bg-white/10 hover:text-white"
            >
              ← Top islands
            </button>

            {/* Island banner */}
            <div className="flex flex-col gap-3 rounded-xl border border-white/8 bg-linear-to-r from-[#00d4ff]/12 via-[#17181d] to-[#17181d] p-4 md:flex-row md:items-center md:justify-between md:p-5">
              <div className="min-w-0">
                <h2 className="font-display text-3xl md:text-5xl font-extrabold uppercase leading-none wrap-break-word">
                  {info.title ?? info.code}
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {info.creatorCode && (
                    <span className="rounded-md bg-white/8 px-2 py-0.5 text-xs font-semibold text-white/75">by {info.creatorCode}</span>
                  )}
                  <span className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-xs font-semibold text-white/75">{info.code}</span>
                  {info.createdIn && (
                    <span className="rounded-md bg-white/8 px-2 py-0.5 text-xs font-semibold text-white/75">Made in {info.createdIn}</span>
                  )}
                  {(info.tags ?? []).slice(0, 6).map(t => (
                    <span key={t} className="rounded-md bg-[#00d4ff]/12 px-2 py-0.5 text-xs font-semibold capitalize text-[#7fe8ff]">{t}</span>
                  ))}
                </div>
              </div>
              {info.creatorCode && (
                <a
                  href={`https://www.fortnite.com/@${encodeURIComponent(info.creatorCode)}/${info.code}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 self-start rounded-lg bg-white px-4 py-2.5 font-display text-base font-extrabold uppercase tracking-wide text-black hover:bg-white/90 md:self-center"
                >
                  Open on fortnite.com
                </a>
              )}
            </div>

            {/* Numbers */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <StatPanel
                title="Last 24 hours"
                color="#14b8d6"
                aside="Hourly data"
                big={[
                  { label: 'Players this hour', value: formatNumber(latest(hourly.peakCCU)) },
                  { label: 'Peak players',      value: formatNumber(maxOf(hourly.peakCCU)) },
                  { label: 'Plays',             value: formatNumber(sumOf(hourly.plays)) },
                  { label: 'Minutes played',    value: formatNumber(sumOf(hourly.minutesPlayed)) },
                ]}
              />
              <StatPanel
                title="Last 7 days"
                color="#a346e0"
                aside="Daily data"
                big={[
                  { label: 'Peak players',       value: formatNumber(maxOf(daily.peakCCU)) },
                  { label: 'Avg players / day',  value: formatNumber(average(daily.uniquePlayers)) },
                  { label: 'Plays',              value: formatNumber(sumOf(daily.plays)) },
                  { label: 'Avg minutes / player', value: formatNumber(average(daily.averageMinutesPerPlayer), 1) },
                ]}
                small={[
                  { label: 'Minutes played',     value: formatNumber(sumOf(daily.minutesPlayed)) },
                  { label: 'New favourites',     value: formatNumber(sumOf(daily.favorites)) },
                  { label: 'Recommendations',    value: formatNumber(sumOf(daily.recommendations)) },
                  { label: 'Come back next day', value: formatPercent(lastRetention?.d1) },
                ]}
              />
            </div>

            {/* Chart */}
            <section className="overflow-hidden rounded-xl border border-white/8 bg-[#17181d]">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
                <h3 className="font-display text-2xl font-extrabold uppercase leading-none">Peak players</h3>
                <div className="flex gap-1.5">
                  {([['hour', '24 hours'], ['day', '7 days']] as const).map(([value, labelText]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRange(value)}
                      className={`rounded-lg px-3 py-1.5 text-sm font-bold transition-colors ${
                        range === value ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {labelText}
                    </button>
                  ))}
                </div>
              </div>
              <div className="px-2 pb-2 pt-3 md:px-4">
                <PlayerChart key={range} points={(range === 'hour' ? hourly.peakCCU : daily.peakCCU) ?? []} range={range} />
              </div>
            </section>

            <p className="pt-2 text-center text-xs text-white/30">
              Official data from Epic's Fortnite Ecosystem API. Very small numbers are hidden by Epic and show as —.
            </p>
          </div>
        )}
      </main>
    </div>
  )
}

export default Islands
