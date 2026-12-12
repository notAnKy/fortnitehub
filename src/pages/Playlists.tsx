import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import { getPlaylists } from '../api/fortniteApi'
import { useEscape } from '../hooks/useEscape'
import { GROUPS, buildGameModes } from '../lib/playlists'
import type { GameMode } from '../lib/playlists'

type BuildFilter = 'any' | 'build' | 'zerobuild'

const CONTAINER = 'max-w-370 mx-auto px-4 sm:px-8 lg:px-14'
const GRID = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 md:gap-3'

const BUILD_OPTIONS: { value: BuildFilter; label: string }[] = [
  { value: 'any',       label: 'Any'        },
  { value: 'build',     label: 'Build'      },
  { value: 'zerobuild', label: 'Zero Build' },
]

const shortDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : undefined

const tagsFor = (m: GameMode) =>
  [
    m.zeroBuild && 'Zero Build',
    m.ranked && 'Ranked',
    m.tournament && 'Tournament',
    m.limitedTime && 'Limited time',
  ].filter((t): t is string => !!t)

// ── Pieces ───────────────────────────────────────────────────────────────────

const Pill = ({ label, count, active, onClick }: { label: string; count?: number; active: boolean; onClick: () => void }) => (
  <button
    onClick={onClick}
    className={`shrink-0 flex items-center rounded-lg px-3 py-1.5 text-sm font-bold transition-colors ${
      active ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
    }`}
  >
    {label}
    {count !== undefined && (
      <span className={`ml-1.5 text-xs tabular-nums ${active ? 'text-black/50' : 'text-white/35'}`}>{count}</span>
    )}
  </button>
)

const ModeCard = ({ mode, onOpen }: { mode: GameMode; onOpen: () => void }) => {
  const tags = tagsFor(mode)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex flex-col rounded-xl border border-white/6 bg-[#17181d] p-4 text-left outline-3 outline-transparent transition-[outline-color] duration-150 hover:outline-white focus-visible:outline-white"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-bold uppercase tracking-wide text-white/45">
            {mode.teamLabel} · {mode.maxPlayers} players
          </p>
          <h3 className="mt-0.5 font-display text-2xl font-extrabold uppercase leading-[0.95] text-white">{mode.name}</h3>
        </div>
        {mode.image && (
          <img src={mode.image} alt="" loading="lazy" decoding="async" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
        )}
      </div>
      {mode.description && <p className="mt-2 text-sm leading-relaxed text-white/55 line-clamp-2">{mode.description}</p>}
      {tags.length > 0 && (
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          {tags.map(t => (
            <span key={t} className="rounded bg-white/6 px-2 py-0.5 text-xs font-semibold text-white/70">{t}</span>
          ))}
        </div>
      )}
    </button>
  )
}

const ModeModal = ({ mode, onClose }: { mode: GameMode; onClose: () => void }) => {
  useEscape(true, onClose)
  const p = mode.source
  const details: { label: string; value?: string }[] = [
    { label: 'Team size',   value: mode.teamSize > 1 ? `${mode.teamLabel} (${mode.teamSize} players)` : 'Solo' },
    { label: 'Max players', value: String(mode.maxPlayers) },
    { label: 'Max teams',   value: p.maxTeams ? String(p.maxTeams) : undefined },
    { label: 'Building',    value: mode.zeroBuild ? 'Zero Build' : 'Build' },
    { label: 'Ranked',      value: mode.ranked ? 'Yes' : 'No' },
    { label: 'Tournament',  value: mode.tournament ? 'Yes' : undefined },
    { label: 'Limited time', value: mode.limitedTime ? 'Yes' : undefined },
    { label: 'First seen',  value: shortDate(mode.firstAdded) },
    { label: 'Versions',    value: mode.versions > 1 ? `${mode.versions} playlist versions in the game files` : undefined },
  ]

  return (
    <div
      className="fixed inset-0 z-150 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode.name}
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#17181d] shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/45 text-white text-2xl leading-none hover:bg-black/65"
        >
          ×
        </button>

        {mode.image && <img src={mode.image} alt="" decoding="async" className="aspect-video w-full object-cover" />}

        <div className="p-6">
          <p className="font-display text-sm font-bold uppercase tracking-widest text-[#00d4ff]">{mode.group}</p>
          <h2 className="mt-1 pr-8 font-display text-4xl font-extrabold uppercase leading-[0.95] text-white">{mode.name}</h2>
          {mode.description && <p className="mt-3 text-sm leading-relaxed text-white/70">{mode.description}</p>}

          <dl className="mt-5 divide-y divide-white/6 border-y border-white/6">
            {details.filter(d => d.value).map(d => (
              <div key={d.label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                <dt className="text-white/45">{d.label}</dt>
                <dd className="text-right font-semibold text-white">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

const Playlists = () => {
  const [modes, setModes] = useState<GameMode[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [group, setGroup] = useState<string>('all')
  const [build, setBuild] = useState<BuildFilter>('any')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<GameMode | null>(null)
  const deferredSearch = useDeferredValue(search)

  useEffect(() => {
    getPlaylists()
      .then(data => setModes(buildGameModes(data)))
      .catch(() => setError('Failed to load game modes'))
      .finally(() => setLoading(false))
  }, [])

  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>()
    modes.forEach(m => counts.set(m.group, (counts.get(m.group) ?? 0) + 1))
    return GROUPS.filter(g => counts.has(g.label)).map(g => ({ label: g.label, count: counts.get(g.label)! }))
  }, [modes])

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase()
    return modes.filter(m =>
      (group === 'all' || m.group === group) &&
      (build === 'any' || (build === 'zerobuild') === m.zeroBuild) &&
      (!q || `${m.name} ${m.group} ${m.description ?? ''}`.toLowerCase().includes(q)),
    )
  }, [modes, group, build, deferredSearch])

  // Group the results into sections in the GROUPS order.
  const sections = useMemo(
    () => groupCounts
      .map(g => ({ label: g.label, modes: filtered.filter(m => m.group === g.label) }))
      .filter(s => s.modes.length),
    [groupCounts, filtered],
  )

  const closeModal = useCallback(() => setSelected(null), [])

  usePageMeta({
    title: 'Fortnite Game Modes – All Playlists | FNHub',
    description: 'Every Fortnite game mode in one place: Battle Royale, Zero Build, Reload, Blitz Royale, Fortnite OG, Ranked, Rocket Racing, LEGO Fortnite and limited-time modes.',
  })

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header ── */}
      <header className="px-4 pt-7 pb-5 md:pt-9 md:pb-6 text-center">
        <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-none">
          Fortnite Game Modes
        </h1>
        <p className="mt-1.5 font-display text-base md:text-lg font-bold uppercase tracking-wide text-[#00d4ff]">
          {loading ? 'Loading modes…' : `${filtered.length} modes`}
        </p>
      </header>

      {/* ── Controls (sticky under the navbar) ── */}
      {!loading && !error && (
        <div className="sticky top-14 z-50 bg-[#0e0f13]/95 backdrop-blur border-y border-white/6">
          <div className={`${CONTAINER} pt-2.5 pb-2 flex flex-wrap items-center gap-2`}>
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search modes"
              aria-label="Search game modes"
              className="w-full sm:w-72 rounded-lg border border-transparent bg-white/6 px-3.5 py-2 text-sm text-white placeholder-white/35 outline-none focus:border-white/25"
            />
            <div className="hidden sm:block flex-1" />
            <div className="flex gap-1.5">
              {BUILD_OPTIONS.map(o => (
                <Pill key={o.value} label={o.label} active={build === o.value} onClick={() => setBuild(o.value)} />
              ))}
            </div>
          </div>
          <div className={`${CONTAINER} pb-2.5`}>
            <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
              <Pill label="All" count={modes.length} active={group === 'all'} onClick={() => setGroup('all')} />
              {groupCounts.map(g => (
                <Pill key={g.label} label={g.label} count={g.count} active={group === g.label} onClick={() => setGroup(g.label)} />
              ))}
            </div>
          </div>
        </div>
      )}

      <main className={`${CONTAINER} py-8`}>
        {loading && (
          <div className="flex flex-col items-center justify-center h-80 gap-4">
            <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Loading game modes</p>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center h-64 gap-2 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">Couldn't load game modes</p>
            <p className="text-sm text-white/50">Try refreshing the page.</p>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">Nothing matches</p>
            <button
              onClick={() => { setSearch(''); setGroup('all'); setBuild('any') }}
              className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-black hover:bg-white/90"
            >
              Clear search and filters
            </button>
          </div>
        )}

        {sections.map(s => (
          <section key={s.label} className="mb-10">
            <div className="mb-3.5 flex items-baseline gap-3">
              <h2 className="font-display text-2xl md:text-3xl font-extrabold uppercase tracking-tight leading-none">{s.label}</h2>
              <span className="font-display text-base font-bold text-white/35 tabular-nums">{s.modes.length}</span>
            </div>
            <div className={GRID}>
              {s.modes.map(m => <ModeCard key={m.key} mode={m} onOpen={() => setSelected(m)} />)}
            </div>
          </section>
        ))}

        {!loading && !error && (
          <p className="mt-4 text-center text-xs text-white/30">
            Built from the game files: test and placeholder playlists are hidden, and copies of the same mode are merged.
          </p>
        )}
      </main>

      {selected && <ModeModal mode={selected} onClose={closeModal} />}
    </div>
  )
}

export default Playlists
