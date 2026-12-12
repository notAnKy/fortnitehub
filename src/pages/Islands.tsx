import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { usePageMeta } from '../hooks/usePageMeta'
import {
  IslandNotFoundError,
  getIsland,
  getIslandDaily,
  getIslandHourly,
  getGenreTop,
  getGenres,
  getIslandRankings,
  getIslandRecent,
  getLiveTables,
  getLiveTotals,
} from '../api/islandsApi'
import type { Genre, GenreTop, IslandGenreRank, IslandInfo, IslandMetrics, LiveTables, LiveTotals, MetricPoint } from '../api/islandsApi'
import LineChart from '../components/ui/LineChart'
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

type Range = 'day' | 'week'
interface IslandResult {
  info: IslandInfo
  hourly: IslandMetrics
  daily: IslandMetrics
  recent: IslandMetrics | null
  ranks: IslandGenreRank[]
}

// Genre places worth showing on an island page (Epic ranks thousands per genre).
const BADGE_MAX_RANK = 100

// The hourly data covers 7 days; these are the points from the last 24 hours.
const lastDay = (points?: MetricPoint[]) => {
  const since = Date.now() - 24 * 3600 * 1000
  return (points ?? []).filter(p => new Date(p.timestamp).getTime() >= since)
}

const LIVE_REFRESH_MS = 5 * 60 * 1000

const average = (points?: MetricPoint[]) => {
  const v = values(points)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

// ── Time labels ──────────────────────────────────────────────────────────────

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const hourLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric' })
const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const fullLabel = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

const minutesAgo = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  return m < 1 ? 'just now' : `${m} min ago`
}

const Toggle = <T extends string>({ options, value, onChange }: {
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (v: T) => void
}) => (
  <div className="flex gap-1.5">
    {options.map(([v, text]) => (
      <button
        key={v}
        type="button"
        onClick={() => onChange(v)}
        className={`rounded-lg px-3 py-1.5 font-display text-sm font-extrabold uppercase transition-colors ${
          value === v ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
        }`}
      >
        {text}
      </button>
    ))}
  </div>
)

const Spinner = ({ text }: { text: string }) => (
  <div className="flex items-center justify-center gap-3 py-14">
    <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/10 border-t-white" />
    <span className="text-sm text-white/50">{text}</span>
  </div>
)

// ── Ranked table (Epic modes, islands, creators) ─────────────────────────────

interface RankRow {
  key: string
  title: string
  sub: string
  now: number | null
  peak?: number | null
  onOpen?: () => void
}

const RankTable = ({ title, subtitle, rows, showPeak = true, toolbar, footer }: {
  title: string
  subtitle: string
  rows: RankRow[]
  showPeak?: boolean
  toolbar?: React.ReactNode // shown under the title, e.g. a genre picker
  footer?: React.ReactNode
}) => {
  const columns = (
    <div className="hidden gap-6 pr-1 font-display text-xs font-bold uppercase tracking-wide text-white/45 sm:flex">
      <span className="w-24 text-right">Players now</span>
      {showPeak && <span className="w-24 text-right">24h peak</span>}
    </div>
  )
  return (
  <section className="overflow-hidden rounded-xl border border-white/8 bg-[#17181d]">
    <div className="border-b border-white/6 px-4 py-3.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase leading-none md:text-3xl">{title}</h2>
          <p className="mt-1 text-xs text-white/40">{subtitle}</p>
        </div>
        {!toolbar && columns}
      </div>
      {toolbar && (
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1">{toolbar}</div>
          {columns}
        </div>
      )}
    </div>
    <ol>
      {rows.map((row, i) => {
        const inner = (
          <>
            <span className={`w-7 shrink-0 font-display text-xl font-extrabold tabular-nums ${i < 3 ? 'text-[#ffe14d]' : 'text-white/35'}`}>
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-lg font-extrabold uppercase leading-tight md:text-xl">{row.title}</span>
              <span className="block truncate text-xs text-white/45">{row.sub}</span>
            </span>
            <span className="w-20 shrink-0 text-right sm:w-24">
              <span className="block font-display text-lg font-extrabold tabular-nums text-[#4ade80] md:text-xl">{formatNumber(row.now)}</span>
              <span className="block text-[10px] uppercase text-white/35 sm:hidden">now</span>
            </span>
            {showPeak && (
              <span className="hidden w-24 shrink-0 text-right font-display text-lg font-extrabold tabular-nums text-[#00d4ff] sm:block md:text-xl">
                {formatNumber(row.peak)}
              </span>
            )}
          </>
        )
        return (
          <li key={row.key} className="border-b border-white/5 last:border-0">
            {row.onOpen ? (
              <button type="button" onClick={row.onOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/4">
                {inner}
              </button>
            ) : (
              <div className="flex items-center gap-3 px-4 py-3">{inner}</div>
            )}
          </li>
        )
      })}
    </ol>
    {footer}
  </section>
  )
}

// ── Live dashboard (the page's default view) ─────────────────────────────────

type LiveRange = 'hour' | 'day' | 'week'
const LIVE_RANGES = [['hour', '1H'], ['day', '1D'], ['week', '1W']] as const

const ONLINE_COLOR = '#ffe14d'
const IN_MATCH_COLOR = '#4ade80'

// Something loaded from our API: the data once it's here, and whether it's
// still loading or failed (a refresh that fails keeps the old data).
interface Loadable<T> { data: T | null; loading: boolean; failed: boolean }

const PanelMessage = ({ text }: { text: string }) => (
  <p className="rounded-xl border border-white/8 bg-[#17181d] py-12 text-center text-sm text-white/45">{text}</p>
)

const LiveTotalsPanel = ({ data }: { data: LiveTotals }) => {
  const [range, setRange] = useState<LiveRange>('day')
  const series = data.series[range]
  const tiles = [
    { label: 'Online now',             value: data.totals.online,  color: ONLINE_COLOR },
    { label: 'In-match now',           value: data.totals.inMatch, color: IN_MATCH_COLOR },
    { label: '24-hour in-match peak',  value: data.totals.peak24h, color: '#a78bfa' },
    { label: '7-day in-match peak',    value: data.totals.peak7d,  color: '#00d4ff' },
  ]

  return (
      <section className="overflow-hidden rounded-xl border border-white/8 bg-[#17181d]">
        <div className="grid grid-cols-2 gap-y-5 px-4 pt-6 pb-2 md:grid-cols-4">
          {tiles.map(t => (
            <div key={t.label} className="text-center">
              <p className="font-display text-3xl font-extrabold leading-none tabular-nums sm:text-4xl lg:text-5xl" style={{ color: t.color }}>
                {formatNumber(t.value)}
              </p>
              <p className="mt-1.5 font-display text-xs font-bold uppercase tracking-wide text-white/70 sm:text-sm">{t.label}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-5">
          <div className="flex flex-wrap gap-4 text-xs text-white/60">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: ONLINE_COLOR }} />Online</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: IN_MATCH_COLOR }} />In-match</span>
          </div>
          <Toggle options={LIVE_RANGES} value={range} onChange={setRange} />
        </div>
        <div className="px-2 pt-3 pb-2 md:px-4">
          <LineChart
            key={range}
            times={series.map(p => p.t)}
            lines={[
              { label: 'In-match', color: IN_MATCH_COLOR, values: series.map(p => p.inMatch) },
              { label: 'Online', color: ONLINE_COLOR, values: series.map(p => p.online) },
            ]}
            axisLabel={range === 'hour' ? timeLabel : range === 'day' ? hourLabel : dateLabel}
            hoverLabel={fullLabel}
            ariaLabel="Fortnite players over time"
            height={300}
          />
        </div>
        <p className="border-t border-white/6 px-4 py-3 text-xs leading-relaxed text-white/40">
          Official numbers from Epic for the whole game. Online counts everyone in Fortnite, lobby included; in-match
          counts everyone in a game on any mode or island. Epic keeps 7 days of history. Updated {minutesAgo(data.updatedAt)}.
        </p>
      </section>
  )
}

const LiveTablesPanel = ({ data, onOpen }: { data: LiveTables; onOpen: (code: string) => void }) => {
  const [allIslands, setAllIslands] = useState(false)
  const live = data
  const islands = allIslands ? live.islands : live.islands.slice(0, 10)

  return (
    <>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <RankTable
          title="Epic modes"
          subtitle="Battle Royale, Reload, LEGO Fortnite and more"
          rows={live.epicModes.map(m => ({
            key: m.code, title: m.title, sub: m.code, now: m.now, peak: m.peak24, onOpen: () => onOpen(m.code),
          }))}
        />
        <RankTable
          title="Top creators"
          subtitle="Players on each creator's tracked islands"
          showPeak={false}
          rows={live.creators.map(c => ({
            key: c.creator,
            title: c.creator === 'epic' ? 'Epic Games' : c.creator,
            sub: `${c.islands} ${c.creator === 'epic' ? 'mode' : 'island'}${c.islands === 1 ? '' : 's'} tracked`,
            now: c.now,
          }))}
        />
      </div>

      <RankTable
        title="Top islands right now"
        subtitle={`Most played of the ${live.tracked.islands} Creative and UEFN islands we track`}
        rows={islands.map(island => ({
          key: island.code,
          title: island.title,
          sub: `by ${island.creator} · ${island.code}`,
          now: island.now,
          peak: island.peak24,
          onOpen: () => onOpen(island.code),
        }))}
        footer={live.islands.length > 10 && (
          <button
            type="button"
            onClick={() => setAllIslands(v => !v)}
            className="w-full border-t border-white/6 py-3 font-display text-sm font-bold uppercase tracking-wide text-white/60 hover:bg-white/4 hover:text-white"
          >
            {allIslands ? 'Show top 10' : `Show all ${live.islands.length}`}
          </button>
        )}
      />
    </>
  )
}

// ── Top islands by genre ─────────────────────────────────────────────────────

const DEFAULT_GENRE = 'party-mini-games'

// `ready` holds the ranking back until the tables above have loaded, so the
// two don't ask Epic for lots of data at the same moment.
const GenreRankings = ({ ready, onOpen }: { ready: boolean; onOpen: (code: string) => void }) => {
  const [genres, setGenres] = useState<Genre[] | null>(null)
  const [slug, setSlug] = useState(DEFAULT_GENRE)
  const [tops, setTops] = useState<Record<string, GenreTop | 'failed'>>({})

  // Genre list once; state is only set after the request finishes.
  useEffect(() => {
    getGenres().then(setGenres).catch(() => setGenres([]))
  }, [])

  // Each genre's top 10 the first time it's picked (kept for the visit).
  const top = tops[slug]
  useEffect(() => {
    if (top || !ready) return
    getGenreTop(slug)
      .then(data => setTops(prev => ({ ...prev, [slug]: data })))
      .catch(() => setTops(prev => ({ ...prev, [slug]: 'failed' })))
  }, [slug, top, ready])

  if (genres && genres.length === 0) return null // genre list unavailable: hide the section
  const name = genres?.find(g => g.slug === slug)?.name ?? ''
  const data = top && top !== 'failed' ? top : null

  return (
    <RankTable
      title="Top islands by genre"
      subtitle={data?.total
        ? `Epic's hourly ranking of ${formatNumber(data.total)} ${name} islands`
        : "Epic's hourly ranking for each genre"}
      toolbar={genres && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
          {genres.map(g => (
            <button
              key={g.slug}
              type="button"
              onClick={() => setSlug(g.slug)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                g.slug === slug ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}
      rows={(data?.islands ?? []).map(island => ({
        key: island.code,
        title: island.title,
        sub: island.creator ? `by ${island.creator} · ${island.code}` : island.code,
        now: island.now,
        peak: island.peak24,
        onOpen: () => onOpen(island.code),
      }))}
      footer={!data && (top === 'failed'
        ? <p className="py-10 text-center text-sm text-white/45">This genre's ranking isn't available right now.</p>
        : <Spinner text="Loading genre ranking…" />)}
    />
  )
}

// The page's default view. The totals and chart arrive in about a second;
// the tables take longer, so each part shows as soon as it's ready.
const LiveDashboard = ({ totals, tables, onOpen }: {
  totals: Loadable<LiveTotals>
  tables: Loadable<LiveTables>
  onOpen: (code: string) => void
}) => (
  <div className="space-y-3">
    {totals.data
      ? <LiveTotalsPanel data={totals.data} />
      : totals.loading
        ? <Spinner text="Asking Epic for live numbers…" />
        : <PanelMessage text="Live player numbers aren't available right now. Try again in a moment." />}

    {tables.data
      ? <LiveTablesPanel data={tables.data} onOpen={onOpen} />
      : tables.loading
        ? <Spinner text="Ranking Epic modes and top islands…" />
        : <PanelMessage text="The rankings aren't available right now. You can still search any island code above." />}

    <GenreRankings ready={!tables.loading} onOpen={onOpen} />
  </div>
)

// ── Page ─────────────────────────────────────────────────────────────────────

const Islands = () => {
  const [params, setParams] = useSearchParams()
  const initialCode = parseIslandCode(params.get('code') ?? '')
  const [query, setQuery] = useState(initialCode ?? '')
  const [loading, setLoading] = useState(!!initialCode)
  const [error, setError] = useState<{ title: string; body: string } | null>(null)
  const [result, setResult] = useState<IslandResult | null>(null)
  const [range, setRange] = useState<Range>('day')
  const [recent, setRecent] = useState<RecentIsland[]>(loadRecent)
  const requestId = useRef(0)
  const [totals, setTotals] = useState<Loadable<LiveTotals>>({ data: null, loading: true, failed: false })
  const [tables, setTables] = useState<Loadable<LiveTables>>({ data: null, loading: true, failed: false })

  // Live numbers: load both parts separately (so the fast totals don't wait for
  // the tables), then refresh every 5 minutes while the tab is open. Vercel
  // serves them from cache, so this costs Epic nothing extra.
  // State is only set after each request finishes.
  useEffect(() => {
    const load = () => {
      getLiveTotals()
        .then(data => setTotals({ data, loading: false, failed: false }))
        .catch(() => setTotals(prev => ({ ...prev, loading: false, failed: true })))
      getLiveTables()
        .then(data => setTables({ data, loading: false, failed: false }))
        .catch(() => setTables(prev => ({ ...prev, loading: false, failed: true })))
    }
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, LIVE_REFRESH_MS)
    return () => clearInterval(timer)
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
      const [info, hourly, daily, recent, ranks] = await Promise.all([
        getIsland(code),
        getIslandHourly(code),
        getIslandDaily(code),
        getIslandRecent(code).catch(() => null), // nice to have, not essential
        getIslandRankings(code).catch(() => []), // nice to have, not essential
      ])
      if (id !== requestId.current) return
      setResult({ info, hourly, daily, recent, ranks })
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
  const isEpic = info?.creatorCode === 'epic'
  const day = hourly && {
    peakCCU: lastDay(hourly.peakCCU),
    plays: lastDay(hourly.plays),
    minutesPlayed: lastDay(hourly.minutesPlayed),
  }
  const playersNow = latest(result?.recent?.peakCCU) ?? latest(hourly?.peakCCU)
  const chartPoints = (range === 'day' ? day?.peakCCU : hourly?.peakCCU) ?? []
  const lastRetention = [...(daily?.retention ?? [])].reverse().find(r => r.d1 != null || r.d7 != null)

  usePageMeta(info
    ? {
        title: `${info.title ?? info.code} – Fortnite Island Stats & Player Count | FNHub`,
        description: `Player count and stats for the Fortnite island ${info.title ?? ''} (${info.code})${info.creatorCode ? ` by ${info.creatorCode}` : ''}: peak players, plays, minutes played and retention.`,
      }
    : {
        title: 'Fortnite Player Count Right Now – Live Players & Island Stats | FNHub',
        description: 'How many people are playing Fortnite right now: live player counts for Battle Royale, Reload, LEGO Fortnite and the most played Creative maps, plus stats for any island code.',
      })

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header + search ── */}
      <header className="px-4 pt-7 pb-6 md:pt-9 md:pb-8 text-center border-b border-white/6">
        <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-none">
          Fortnite Player Count
        </h1>
        <p className="mt-1.5 font-display text-base md:text-lg font-bold uppercase tracking-wide text-[#00d4ff]">
          Live players and stats for any island
        </p>

        <form className="mx-auto mt-5 flex max-w-xl gap-2" onSubmit={e => { e.preventDefault(); submit() }}>
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search an island code, e.g. 1234-5678-9012, or a map link"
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
          <LiveDashboard totals={totals} tables={tables} onOpen={open} />
        )}

        {!result && !loading && !error && (
          <div className="mx-auto max-w-xl py-10 text-center text-sm leading-relaxed text-white/45">
            <p>
              Search the code of any public Creative or UEFN island to see how many people play it:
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
              ← Player count
            </button>

            {/* Island banner */}
            <div className="flex flex-col gap-3 rounded-xl border border-white/8 bg-linear-to-r from-[#00d4ff]/12 via-[#17181d] to-[#17181d] p-4 md:flex-row md:items-center md:justify-between md:p-5">
              <div className="min-w-0">
                <h2 className="font-display text-3xl md:text-5xl font-extrabold uppercase leading-none wrap-break-word">
                  {info.title ?? info.code}
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {info.creatorCode && (
                    <span className="rounded-md bg-white/8 px-2 py-0.5 text-xs font-semibold text-white/75">
                      {isEpic ? 'Made by Epic Games' : `by ${info.creatorCode}`}
                    </span>
                  )}
                  <span className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-xs font-semibold text-white/75">{info.code}</span>
                  {info.createdIn && !isEpic && (
                    <span className="rounded-md bg-white/8 px-2 py-0.5 text-xs font-semibold text-white/75">Made in {info.createdIn}</span>
                  )}
                  {(result.ranks ?? [])
                    .filter(r => r.rank <= BADGE_MAX_RANK)
                    .map(r => (
                      <span
                        key={r.genreSlug}
                        className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                          r.rank <= 10 ? 'bg-[#ffe14d] text-black' : 'bg-[#ffe14d]/15 text-[#ffe14d]'
                        }`}
                        title="Epic's hourly genre ranking"
                      >
                        #{r.rank} in {r.genre}
                      </span>
                    ))}
                  {(info.tags ?? []).slice(0, 6).map(t => (
                    <span key={t} className="rounded-md bg-[#00d4ff]/12 px-2 py-0.5 text-xs font-semibold capitalize text-[#7fe8ff]">{t}</span>
                  ))}
                </div>
              </div>
              {info.creatorCode && !isEpic && (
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
                  { label: 'Players now',    value: formatNumber(playersNow) },
                  { label: 'Peak players',   value: formatNumber(maxOf(day?.peakCCU)) },
                  { label: 'Plays',          value: formatNumber(sumOf(day?.plays)) },
                  { label: 'Minutes played', value: formatNumber(sumOf(day?.minutesPlayed)) },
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
                <Toggle options={[['day', '24 hours'], ['week', '7 days']] as const} value={range} onChange={setRange} />
              </div>
              <div className="px-2 pb-2 pt-3 md:px-4">
                <LineChart
                  key={range}
                  times={chartPoints.map(p => p.timestamp)}
                  lines={[{ label: 'Peak players', color: '#00d4ff', values: chartPoints.map(p => p.value) }]}
                  axisLabel={range === 'day' ? hourLabel : dateLabel}
                  hoverLabel={fullLabel}
                  ariaLabel={`Peak players over the last ${range === 'day' ? '24 hours' : '7 days'}`}
                />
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
