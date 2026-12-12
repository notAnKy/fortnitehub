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

const BigStat = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <div className="rounded-xl border border-white/6 bg-[#17181d] p-4 md:p-5">
    <p className="font-display text-sm md:text-base font-bold uppercase tracking-wide text-white/45">{label}</p>
    <p className="mt-1 font-display text-4xl md:text-5xl font-extrabold leading-none tabular-nums text-white">{value}</p>
    {sub && <p className="mt-2 text-xs md:text-sm text-white/45">{sub}</p>}
  </div>
)

const SmallStat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-white/4 px-3.5 py-3">
    <p className="text-xs text-white/45">{label}</p>
    <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-white">{value}</p>
  </div>
)

const ModeTable = ({ stats }: { stats: InputStats }) => {
  const rows = MODES
    .map(m => ({ ...m, s: stats[m.key] as ModeStats | undefined }))
    .filter(r => r.s?.matches)
  if (!rows.length) return null

  const cols: { label: string; get: (s: ModeStats) => string }[] = [
    { label: 'Matches',     get: s => num(s.matches) },
    { label: 'Wins',        get: s => num(s.wins) },
    { label: 'Win %',       get: s => pct(s.winRate) },
    { label: 'Kills',       get: s => num(s.kills) },
    { label: 'K/D',         get: s => num(s.kd, 2) },
    { label: 'Kills/Match', get: s => num(s.killsPerMatch, 2) },
    { label: 'Top 10',      get: s => num(s.top10 ?? s.top5 ?? s.top3) },
    { label: 'Top 25',      get: s => num(s.top25 ?? s.top12 ?? s.top6) },
    { label: 'Time',        get: s => playtime(s.minutesPlayed) },
  ]

  return (
    <div className="overflow-x-auto rounded-xl border border-white/6 bg-[#17181d]">
      <table className="w-full min-w-180 text-sm">
        <thead>
          <tr className="border-b border-white/6 text-left">
            <th className="px-4 py-3 font-display text-base font-bold uppercase tracking-wide text-white/45">Mode</th>
            {cols.map(c => (
              <th key={c.label} className="px-4 py-3 text-right text-xs font-semibold text-white/45 whitespace-nowrap">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key} className="border-b border-white/4 last:border-0 hover:bg-white/2">
              <td className="px-4 py-3 font-display text-lg font-extrabold uppercase text-white">{r.label}</td>
              {cols.map(c => (
                <td key={c.label} className="px-4 py-3 text-right font-semibold tabular-nums text-white whitespace-nowrap">
                  {c.get(r.s!)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
            {/* Player row */}
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="min-w-0">
                <h2 className="truncate font-display text-4xl md:text-5xl font-extrabold uppercase leading-none">
                  {data.account.name}
                </h2>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-white/50">
                  <span>{PLATFORM_LABELS[result!.platform] ?? result!.platform}</span>
                  <span>·</span>
                  <span>{timeWindow === 'season' ? 'This season' : 'Lifetime'}</span>
                  {data.battlePass?.level > 1 && (<><span>·</span><span>Battle Pass level {data.battlePass.level}</span></>)}
                  {lastPlayed && (<><span>·</span><span>Last match {lastPlayed}</span></>)}
                </p>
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
                {/* Headline numbers */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-3">
                  <BigStat label="Wins"    value={num(o.wins)}    sub={`${pct(o.winRate)} win rate`} />
                  <BigStat label="Kills"   value={num(o.kills)}   sub={`${num(o.killsPerMatch, 2)} per match`} />
                  <BigStat label="K/D"     value={num(o.kd, 2)}   sub={`${num(o.deaths)} deaths`} />
                  <BigStat label="Matches" value={num(o.matches)} sub={`${playtime(o.minutesPlayed)} played`} />
                </div>

                {/* Everything else */}
                <div className="mt-2.5 md:mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 md:gap-3">
                  <SmallStat label="Score"            value={num(o.score)} />
                  <SmallStat label="Score per match"  value={num(o.scorePerMatch)} />
                  <SmallStat label="Kills per minute" value={num(o.killsPerMin, 2)} />
                  <SmallStat label="Players outlived" value={num(o.playersOutlived)} />
                  <SmallStat label="Top 10"           value={num(o.top10)} />
                  <SmallStat label="Top 25"           value={num(o.top25)} />
                </div>

                {/* Per mode */}
                <h3 className="mt-10 mb-3.5 font-display text-2xl md:text-3xl font-extrabold uppercase tracking-tight leading-none">
                  By mode
                </h3>
                <ModeTable stats={current!} />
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
