import { useCallback, useEffect, useRef, useState } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import { useSearchParams } from 'react-router-dom'
import { getPlayerStats, StatsError } from '../api/fortniteApi'
import type { StatsErrorCode } from '../api/fortniteApi'
import type { InputStats, ModeStats, PlayerStats } from '../types/fortnite'
import Surprise from '../components/Surprise'
import { isSecretCode } from '../lib/surprise'

type TimeWindow = 'lifetime' | 'season'
type InputKey = 'all' | 'keyboardMouse' | 'gamepad' | 'touch'

const CONTAINER = 'max-w-370 mx-auto px-4 sm:px-8 lg:px-14'

const PLATFORM_LABELS: Record<string, string> = {
  epic: 'Epic Games',
  psn: 'PlayStation',
  xbl: 'Xbox',
}

const INPUT_TABS: { value: InputKey; label: string }[] = [
  { value: 'all',           label: 'All inputs'       },
  { value: 'keyboardMouse', label: 'Keyboard & Mouse' },
  { value: 'gamepad',       label: 'Controller'       },
  { value: 'touch',         label: 'Touch'            },
]

const MODES: { key: keyof InputStats; label: string }[] = [
  { key: 'solo',  label: 'Solo'  },
  { key: 'duo',   label: 'Duo'   },
  { key: 'squad', label: 'Squad' },
  { key: 'ltm',   label: 'LTM'   },
]

// ── Formatting ───────────────────────────────────────────────────────────────

const num = (n?: number, decimals = 0) =>
  n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

const pct = (n?: number) => (n == null ? '—' : `${num(n, 1)}%`)

const playtime = (mins?: number) => {
  if (!mins) return '—'
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  if (d > 0) return `${d.toLocaleString()}d ${h}h`
  return h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`
}

const shortDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : null

const ERROR_TEXT: Record<StatsErrorCode, { title: string; body: (name: string, tw: TimeWindow) => string }> = {
  'not-found': {
    title: 'Player not found',
    body: name => `No account called "${name}" on Epic, PlayStation or Xbox. Check the spelling.`,
  },
  'no-matches': {
    title: 'No matches yet',
    body: (name, tw) =>
      tw === 'season'
        ? `${name} hasn't played a match this season. Try Lifetime.`
        : `${name} hasn't played any matches yet.`,
  },
  private: {
    title: 'Stats are private',
    body: name => `${name} has hidden their stats. They can turn on "Show on Career Leaderboard" in Fortnite's settings.`,
  },
  failed: {
    title: "Couldn't load stats",
    body: () => 'Something went wrong while contacting the stats service. Try again in a moment.',
  },
}

// ── Pieces ───────────────────────────────────────────────────────────────────

const Segmented = <T extends string>({
  options, value, onChange, isDisabled,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  isDisabled?: (v: T) => boolean
}) => (
  <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
    {options.map(o => {
      const active = o.value === value
      const disabled = isDisabled?.(o.value) ?? false
      return (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          disabled={disabled}
          className={`shrink-0 rounded-lg px-3.5 py-2 text-sm font-bold transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
            active ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          {o.label}
        </button>
      )
    })}
  </div>
)

// Colours per panel, like the in-game style stats card.
const PANEL_COLORS: Record<string, string> = {
  overall: '#41b02b',
  solo:    '#14b8d6',
  duo:     '#f0731b',
  squad:   '#a346e0',
  ltm:     '#e2367f',
}

interface StatItem { label: string; value: string }

// A card with a slanted coloured tab as its header, then the numbers.
const StatPanel = ({
  title, color, aside, big, small, winRate,
}: {
  title: string
  color: string
  aside?: string
  big: StatItem[]
  small?: StatItem[]
  winRate?: number
}) => (
  <section className="overflow-hidden rounded-xl border border-white/8 bg-[#17181d]">
    {/* Header: solid tab with the title, faded strip behind it */}
    <div className="flex items-stretch" style={{ background: `${color}26` }}>
      <h3
        className="py-2 pl-4 pr-8 font-display text-2xl font-extrabold uppercase leading-none tracking-wide text-white"
        style={{ background: color, clipPath: 'polygon(0 0, 100% 0, calc(100% - 16px) 100%, 0 100%)' }}
      >
        {title}
      </h3>
      {aside && (
        <p className="ml-auto self-center pr-4 font-display text-sm font-bold uppercase tracking-wide text-white/70">
          {aside}
        </p>
      )}
    </div>

    {/* Main numbers */}
    <div className={`grid grid-cols-2 ${big.length >= 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-px bg-white/5`}>
      {big.map(s => (
        <div key={s.label} className="bg-[#17181d] px-4 py-3.5">
          <p className="font-display text-3xl md:text-4xl font-extrabold leading-none tabular-nums text-white">{s.value}</p>
          <p className="mt-1.5 font-display text-sm font-bold uppercase tracking-wide" style={{ color }}>{s.label}</p>
        </div>
      ))}
    </div>

    {/* Win rate bar */}
    {winRate != null && (
      <div className="px-4 pt-3">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, winRate))}%`, background: color }} />
        </div>
      </div>
    )}

    {/* Smaller numbers */}
    {small && small.length > 0 && (
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 px-4 py-3.5">
        {small.map(s => (
          <div key={s.label}>
            <dt className="text-xs text-white/45">{s.label}</dt>
            <dd className="font-display text-lg font-bold tabular-nums text-white">{s.value}</dd>
          </div>
        ))}
      </dl>
    )}
  </section>
)

const ModeCards = ({ stats }: { stats: InputStats }) => {
  const modes = MODES
    .map(m => ({ ...m, s: stats[m.key] as ModeStats | undefined }))
    .filter(m => m.s?.matches)
  if (!modes.length) return null

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {modes.map(({ key, label, s }) => (
        <StatPanel
          key={key}
          title={label}
          color={PANEL_COLORS[key]}
          aside={`${num(s!.matches)} matches`}
          winRate={s!.winRate}
          big={[
            { label: 'Wins',  value: num(s!.wins) },
            { label: 'Win %', value: pct(s!.winRate) },
            { label: 'Kills', value: num(s!.kills) },
            { label: 'K/D',   value: num(s!.kd, 2) },
          ]}
          small={[
            { label: 'Kills per match', value: num(s!.killsPerMatch, 2) },
            { label: 'Top 10',          value: num(s!.top10 ?? s!.top5 ?? s!.top3) },
            { label: 'Top 25',          value: num(s!.top25 ?? s!.top12 ?? s!.top6) },
            { label: 'Time played',     value: playtime(s!.minutesPlayed) },
          ]}
        />
      ))}
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

const Stats = () => {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('name') ?? '')
  const [timeWindow, setTimeWindow] = useState<TimeWindow>(params.get('time') === 'season' ? 'season' : 'lifetime')
  const [input, setInput] = useState<InputKey>('all')
  // A link like /stats?name=Ninja starts in the loading state and searches on load.
  const [loading, setLoading] = useState(() => !!params.get('name')?.trim())
  const [error, setError] = useState<{ code: StatsErrorCode; name: string } | null>(null)
  const [result, setResult] = useState<{ data: PlayerStats; platform: string } | null>(null)
  const requestId = useRef(0)
  const [showSurprise, setShowSurprise] = useState(false)
  const closeSurprise = useCallback(() => setShowSurprise(false), [])

  // Fetches stats and stores the outcome; the latest request wins if several overlap.
  // State is only set after the await, so this is safe to start from an effect.
  const fetchStats = useCallback(async (id: number, name: string, tw: TimeWindow) => {
    try {
      const found = await getPlayerStats(name, tw)
      if (id !== requestId.current) return
      setResult(found)
      setInput(prev => (found.data.stats?.[prev]?.overall ? prev : 'all'))
    } catch (e: unknown) {
      if (id !== requestId.current) return
      setResult(null)
      setError({ code: e instanceof StatsError ? e.code : 'failed', name })
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [])

  const lookup = (name: string, tw: TimeWindow) => {
    setLoading(true)
    setError(null)
    fetchStats(++requestId.current, name, tw)
  }

  // Search straight away when the page is opened from a link.
  useEffect(() => {
    const name = params.get('name')?.trim()
    if (name) fetchStats(++requestId.current, name, params.get('time') === 'season' ? 'season' : 'lifetime')
    // Only on first load; later searches update the URL themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = (tw: TimeWindow = timeWindow) => {
    const name = query.trim()
    if (!name) return
    // The secret code opens the surprise instead of searching (and never goes in the URL).
    if (isSecretCode(name)) {
      setQuery('')
      setShowSurprise(true)
      return
    }
    setParams(tw === 'season' ? { name, time: 'season' } : { name }, { replace: true })
    lookup(name, tw)
  }

  // Switching Lifetime/Season re-runs the last search.
  const changeTimeWindow = (tw: TimeWindow) => {
    setTimeWindow(tw)
    if (result || error) submit(tw)
  }

  const data = result?.data
  const current = data?.stats?.[input]
  const o = current?.overall
  const lastPlayed = shortDate(data?.stats?.all?.overall?.lastModified)

  usePageMeta(data
    ? {
        title: `${data.account.name} Fortnite Stats – Wins, K/D & Kills | FNHub`,
        description: `${data.account.name}'s Fortnite stats: wins, kills, K/D ratio, matches and win rate by mode and input, for ${timeWindow === 'season' ? 'this season' : 'lifetime'}.`,
      }
    : {
        title: 'Fortnite Stats Tracker – Wins, K/D & Kills | FNHub',
        description: 'Look up any Fortnite player on Epic Games, PlayStation or Xbox: wins, kills, K/D ratio, matches and win rate, lifetime or this season.',
      })

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header + search ── */}
      <header className="px-4 pt-7 pb-6 md:pt-9 md:pb-8 text-center border-b border-white/6">
        <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-none">
          Fortnite Player Stats
        </h1>
        <p className="mt-1.5 font-display text-base md:text-lg font-bold uppercase tracking-wide text-[#00d4ff]">
          Epic Games · PlayStation · Xbox
        </p>

        <form
          className="mx-auto mt-5 flex max-w-xl gap-2"
          onSubmit={e => { e.preventDefault(); submit() }}
        >
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Enter an Epic, PlayStation or Xbox name"
            aria-label="Player name"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-lg border border-transparent bg-white/6 px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none focus:border-white/25"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="shrink-0 rounded-lg bg-white px-5 py-2.5 font-display text-base font-extrabold uppercase tracking-wide text-black hover:bg-white/90 disabled:opacity-40"
          >
            {loading ? 'Searching…' : 'Search'}
          </button>
        </form>

        <div className="mt-3 flex justify-center">
          <Segmented
            options={[{ value: 'lifetime', label: 'Lifetime' }, { value: 'season', label: 'This season' }]}
            value={timeWindow}
            onChange={changeTimeWindow}
          />
        </div>
      </header>

      <main className={`${CONTAINER} py-8`}>
        {loading && !data && (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Checking all platforms</p>
          </div>
        )}

        {error && !loading && (
          <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-2 py-16 text-center">
            <p className="font-display text-3xl font-extrabold uppercase">{ERROR_TEXT[error.code].title}</p>
            <p className="text-sm text-white/55">{ERROR_TEXT[error.code].body(error.name, timeWindow)}</p>
          </div>
        )}

        {!data && !loading && !error && (
          <p className="py-16 text-center text-sm text-white/40">
            Search a player to see their wins, kills, K/D and more.
          </p>
        )}

        {data && (
          <div className={`transition-opacity ${loading ? 'opacity-50' : ''}`}>
            {/* Player banner */}
            <div className="mb-4 flex flex-col gap-4 rounded-xl border border-white/8 bg-linear-to-r from-[#00d4ff]/12 via-[#17181d] to-[#17181d] p-4 md:flex-row md:items-center md:justify-between md:p-5">
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#00d4ff] font-display text-3xl font-extrabold text-black">
                  {data.account.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-4xl md:text-5xl font-extrabold uppercase leading-none">
                    {data.account.name}
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[
                      PLATFORM_LABELS[result!.platform] ?? result!.platform,
                      timeWindow === 'season' ? 'This season' : 'Lifetime',
                      data.battlePass?.level > 1 ? `Battle Pass ${data.battlePass.level}` : null,
                      lastPlayed ? `Last match ${lastPlayed}` : null,
                    ].filter(Boolean).map(chip => (
                      <span key={chip!} className="rounded-md bg-white/8 px-2 py-0.5 text-xs font-semibold text-white/75">{chip}</span>
                    ))}
                  </div>
                </div>
              </div>
              <Segmented
                options={INPUT_TABS}
                value={input}
                onChange={setInput}
                isDisabled={v => !data.stats?.[v]?.overall}
              />
            </div>

            {!o ? (
              <p className="py-16 text-center text-sm text-white/40">No matches with this input.</p>
            ) : (
              <>
                {/* Overall */}
                <StatPanel
                  title="Overall"
                  color={PANEL_COLORS.overall}
                  aside={`${playtime(o.minutesPlayed)} played`}
                  winRate={o.winRate}
                  big={[
                    { label: 'Wins',    value: num(o.wins) },
                    { label: 'Win %',   value: pct(o.winRate) },
                    { label: 'K/D',     value: num(o.kd, 2) },
                    { label: 'Kills',   value: num(o.kills) },
                  ]}
                  small={[
                    { label: 'Matches',          value: num(o.matches) },
                    { label: 'Deaths',           value: num(o.deaths) },
                    { label: 'Kills per match',  value: num(o.killsPerMatch, 2) },
                    { label: 'Kills per minute', value: num(o.killsPerMin, 2) },
                    { label: 'Score',            value: num(o.score) },
                    { label: 'Score per match',  value: num(o.scorePerMatch) },
                    { label: 'Top 10',           value: num(o.top10) },
                    { label: 'Players outlived', value: num(o.playersOutlived) },
                  ]}
                />

                {/* Per mode */}
                <h3 className="mt-8 mb-3 font-display text-2xl md:text-3xl font-extrabold uppercase tracking-tight leading-none">
                  By mode
                </h3>
                <ModeCards stats={current!} />
              </>
            )}
          </div>
        )}
      </main>

      {showSurprise && <Surprise onClose={closeSurprise} />}
    </div>
  )
}

export default Stats
