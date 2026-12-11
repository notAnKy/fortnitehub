import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useItemShop } from '../hooks/useItemShop'
import ShopItemCard from '../components/shop/ShopItem'
import type { ShopEntry } from '../types/fortnite'
import {
  getEntryType,
  getVisibleEntries,
  groupIntoSections,
  isLeavingSoon,
  isNewEntry,
} from '../lib/shop'

type Tab = 'all' | 'new' | 'leaving'
type SortBy = 'shop' | 'price-desc' | 'price-asc'

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: 'shop',       label: 'Shop order'       },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'price-asc',  label: 'Price: low to high' },
]

const VBUCK_ICON = 'https://fortnite-api.com/images/vbuck.png'

const GRID =
  'grid grid-flow-row-dense grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 md:gap-3'

// ── Countdown to the daily reset (00:00 UTC) ─────────────────────────────────
// Its own component so the ticking clock does not re-render the item grid.

const msUntilReset = () => {
  const reset = new Date()
  reset.setUTCHours(24, 0, 0, 0)
  return reset.getTime() - Date.now()
}

const formatCountdown = (ms: number) => {
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const ResetCountdown = () => {
  const [ms, setMs] = useState(msUntilReset)
  useEffect(() => {
    const id = setInterval(() => setMs(msUntilReset()), 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="text-white tabular-nums">{formatCountdown(ms)}</span>
}

// ── Small shared pieces ──────────────────────────────────────────────────────

const useEscape = (active: boolean, onEscape: () => void) => {
  useEffect(() => {
    if (!active) return
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onEscape() }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [active, onEscape])
}

const Count = ({ n, active }: { n: number; active?: boolean }) => (
  <span
    className={`ml-1.5 rounded px-1.5 py-px text-xs font-bold tabular-nums ${
      active ? 'bg-black/15 text-black/70' : 'bg-white/8 text-white/50'
    }`}
  >
    {n}
  </span>
)

// ── Filter window ────────────────────────────────────────────────────────────

interface FilterModalProps {
  typeCounts: { key: string; label: string; count: number }[]
  selected: Set<string>
  onToggle: (key: string) => void
  sortBy: SortBy
  onSort: (s: SortBy) => void
  resultCount: number
  onClear: () => void
  onClose: () => void
}

const FilterModal = ({
  typeCounts, selected, onToggle, sortBy, onSort, resultCount, onClear, onClose,
}: FilterModalProps) => {
  useEscape(true, onClose)
  const hasFilters = selected.size > 0 || sortBy !== 'shop'

  return (
    <div
      className="fixed inset-0 z-150 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filter shop"
        className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-white/10 bg-[#17181d] p-5 sm:p-7"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-3xl font-extrabold uppercase text-white">Filter Shop</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full text-white/60 hover:text-white hover:bg-white/8 text-2xl leading-none"
          >
            ×
          </button>
        </div>

        <h3 className="font-display text-lg font-bold uppercase tracking-wide text-white/50 mb-3">Item type</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
          {typeCounts.map(t => {
            const checked = selected.has(t.key)
            return (
              <label
                key={t.key}
                className="flex items-center gap-3 rounded-lg px-2 py-2 cursor-pointer hover:bg-white/4 select-none"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(t.key)}
                  className="peer sr-only"
                />
                <span
                  className={`flex w-5 h-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#00d4ff] ${
                    checked ? 'bg-white border-white' : 'border-white/30'
                  }`}
                >
                  {checked && (
                    <svg viewBox="0 0 12 12" className="w-3 h-3 text-black" fill="none" stroke="currentColor" strokeWidth={2.5}>
                      <path d="M2 6.5l2.5 2.5L10 3.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className="text-sm font-semibold text-white">
                  {t.label} <span className="text-white/40 tabular-nums">[{t.count}]</span>
                </span>
              </label>
            )
          })}
        </div>

        <h3 className="font-display text-lg font-bold uppercase tracking-wide text-white/50 mt-6 mb-3">Sort by</h3>
        <div className="flex flex-wrap gap-2">
          {SORT_OPTIONS.map(o => (
            <button
              key={o.value}
              onClick={() => onSort(o.value)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                sortBy === o.value
                  ? 'bg-white text-black'
                  : 'bg-white/6 text-white/70 hover:bg-white/10 hover:text-white'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        <div className="mt-7 grid grid-cols-2 gap-3">
          <button
            onClick={onClear}
            disabled={!hasFilters}
            className="rounded-xl py-3 font-display text-xl font-extrabold uppercase bg-white/6 text-white/80 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-white/6"
          >
            Clear
          </button>
          <button
            onClick={onClose}
            className="rounded-xl py-3 font-display text-xl font-extrabold uppercase bg-white text-black hover:bg-white/90"
          >
            Show {resultCount} {resultCount === 1 ? 'item' : 'items'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

const Shop = () => {
  const { entries, loading, error } = useItemShop()
  const [tab, setTab] = useState<Tab>('all')
  const [types, setTypes] = useState<Set<string>>(() => new Set())
  const [sortBy, setSortBy] = useState<SortBy>('shop')
  const [filterOpen, setFilterOpen] = useState(false)
  const [sectionsOpen, setSectionsOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('')
  // Fixed at page load: enough precision for "leaving soon" and "16d 6h left".
  const [now] = useState(() => Date.now())
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({})
  const sectionsMenuRef = useRef<HTMLDivElement>(null)

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })

  const visible = useMemo(() => getVisibleEntries(entries), [entries])
  const totalVbucks = useMemo(() => visible.reduce((sum, e) => sum + e.finalPrice, 0), [visible])

  const tabEntries = useMemo(() => ({
    all: visible,
    new: visible.filter(isNewEntry),
    leaving: visible.filter(e => isLeavingSoon(e, now)),
  }), [visible, now])

  const inTab = tabEntries[tab]

  // Counts per item type within the current tab, biggest first.
  const typeCounts = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>()
    for (const e of inTab) {
      const t = getEntryType(e)
      const row = map.get(t.key) ?? { ...t, count: 0 }
      row.count++
      map.set(t.key, row)
    }
    return [...map.values()].sort((a, b) => b.count - a.count)
  }, [inTab])

  const filtered = useMemo(
    () => (types.size ? inTab.filter(e => types.has(getEntryType(e).key)) : inTab),
    [inTab, types],
  )

  const sections = useMemo(() => groupIntoSections(filtered), [filtered])

  const sortedFlat = useMemo(() => {
    if (sortBy === 'shop') return []
    const dir = sortBy === 'price-desc' ? -1 : 1
    return [...filtered].sort((a, b) => dir * (a.finalPrice - b.finalPrice))
  }, [filtered, sortBy])

  const toggleType = (key: string) =>
    setTypes(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const clearFilters = () => { setTypes(new Set()); setSortBy('shop') }

  const changeTab = (t: Tab) => { setTab(t); setTypes(new Set()) }

  // Highlight the section currently on screen in the Sections menu.
  useEffect(() => {
    const obs = new IntersectionObserver(
      items => items.forEach(i => {
        if (i.isIntersecting) setActiveSection(i.target.getAttribute('data-section') ?? '')
      }),
      { rootMargin: '-140px 0px -60% 0px' },
    )
    Object.values(sectionRefs.current).forEach(el => el && obs.observe(el))
    return () => obs.disconnect()
  }, [sections, sortBy])

  // Close the Sections menu on outside click.
  useEffect(() => {
    if (!sectionsOpen) return
    const fn = (e: MouseEvent) => {
      if (!sectionsMenuRef.current?.contains(e.target as Node)) setSectionsOpen(false)
    }
    document.addEventListener('mousedown', fn)
    return () => document.removeEventListener('mousedown', fn)
  }, [sectionsOpen])

  const closeSections = useCallback(() => setSectionsOpen(false), [])
  useEscape(sectionsOpen, closeSections)
  const closeFilter = useCallback(() => setFilterOpen(false), [])

  const jumpTo = (id: string) => {
    sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setSectionsOpen(false)
  }

  const activeFilterCount = types.size + (sortBy !== 'shop' ? 1 : 0)
  const showSections = sortBy === 'shop'

  const TABS: { value: Tab; label: string }[] = [
    { value: 'all',     label: 'All'          },
    { value: 'new',     label: 'New'          },
    { value: 'leaving', label: 'Leaving Soon' },
  ]

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header ── */}
      <header className="px-4 pt-10 pb-6 md:pt-14 md:pb-8 text-center">
        <h1 className="font-display text-5xl md:text-7xl font-extrabold uppercase tracking-tight leading-none">
          Item Shop
        </h1>
        <p className="mt-2 font-display text-lg md:text-xl font-bold uppercase tracking-wide text-[#00d4ff]">
          {today}
        </p>
        {!loading && !error && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-display text-lg md:text-xl font-bold uppercase text-white/50">
            <span className="flex items-center gap-1.5">
              Total
              <img src={VBUCK_ICON} alt="V-Bucks" className="w-4.5 h-4.5" />
              <span className="text-white tabular-nums">{totalVbucks.toLocaleString()}</span>
            </span>
            <span className="hidden sm:block w-px h-5 bg-white/15" />
            <span>Resets in <ResetCountdown /></span>
          </div>
        )}
      </header>

      {/* ── Controls (sticky under the navbar) ── */}
      {!loading && !error && (
        <div className="sticky top-14 z-50 bg-[#0e0f13]/95 backdrop-blur border-y border-white/6">
          <div className="max-w-350 mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">

            {/* Sections menu */}
            <div className="relative" ref={sectionsMenuRef}>
              <button
                onClick={() => setSectionsOpen(v => !v)}
                disabled={!showSections}
                aria-expanded={sectionsOpen}
                className={`rounded-lg px-3.5 py-2 font-display text-base font-bold uppercase tracking-wide transition-colors disabled:opacity-35 ${
                  sectionsOpen ? 'bg-white text-black' : 'bg-white/6 text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                Sections
              </button>
              {sectionsOpen && (
                <div className="absolute left-0 top-full mt-2 w-72 max-h-[60vh] overflow-y-auto rounded-xl border border-white/10 bg-[#17181d] p-1.5 shadow-2xl shadow-black/60">
                  {sections.map(s => (
                    <button
                      key={s.id}
                      onClick={() => jumpTo(s.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-display text-base font-bold uppercase tracking-wide transition-colors ${
                        activeSection === s.id ? 'bg-white text-black' : 'text-white/75 hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      <span className="truncate">{s.name}</span>
                      <span className={`ml-3 text-xs tabular-nums ${activeSection === s.id ? 'text-black/50' : 'text-white/35'}`}>
                        {s.entries.length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Tabs */}
            <div className="order-last sm:order-0 w-full sm:w-auto flex justify-center gap-1.5 overflow-x-auto">
              {TABS.map(t => {
                const active = tab === t.value
                return (
                  <button
                    key={t.value}
                    onClick={() => changeTab(t.value)}
                    className={`shrink-0 flex items-center rounded-lg px-3.5 py-2 text-sm font-bold transition-colors ${
                      active ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {t.label}
                    <Count n={tabEntries[t.value].length} active={active} />
                  </button>
                )
              })}
            </div>

            {/* Filter button */}
            <button
              onClick={() => setFilterOpen(true)}
              className={`flex items-center rounded-lg px-3.5 py-2 font-display text-base font-bold uppercase tracking-wide transition-colors ${
                activeFilterCount
                  ? 'bg-[#00d4ff] text-black'
                  : 'bg-white/6 text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              Filter
              {activeFilterCount > 0 && (
                <span className="ml-1.5 rounded bg-black/20 px-1.5 text-xs tabular-nums">{activeFilterCount}</span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ── Content ── */}
      <main className="max-w-350 mx-auto px-4 py-8">
        {loading && (
          <div className="flex flex-col items-center justify-center h-80 gap-4">
            <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Loading the shop</p>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center h-80 gap-2 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">Couldn't load the shop</p>
            <p className="text-white/50 text-sm">{error}. Try refreshing the page.</p>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">Nothing matches</p>
            <button
              onClick={clearFilters}
              className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-black hover:bg-white/90"
            >
              Clear filters
            </button>
          </div>
        )}

        {/* Sections in shop order */}
        {!loading && !error && showSections && sections.map(section => (
          <section
            key={section.id}
            data-section={section.id}
            ref={el => { sectionRefs.current[section.id] = el }}
            className="mb-12 scroll-mt-44 sm:scroll-mt-36"
          >
            <div className="mb-4 flex items-baseline gap-3">
              <h2 className="font-display text-3xl md:text-4xl font-extrabold uppercase tracking-tight leading-none">
                {section.name}
              </h2>
              <span className="font-display text-lg font-bold text-white/35 tabular-nums">{section.entries.length}</span>
            </div>
            <div className={GRID}>
              {section.entries.map((entry: ShopEntry, i) => (
                <ShopItemCard key={entry.offerId ?? `${section.id}-${i}`} entry={entry} now={now} />
              ))}
            </div>
          </section>
        ))}

        {/* Flat list when sorted by price */}
        {!loading && !error && !showSections && sortedFlat.length > 0 && (
          <section>
            <div className="mb-4 flex items-baseline gap-3">
              <h2 className="font-display text-3xl md:text-4xl font-extrabold uppercase tracking-tight leading-none">
                {SORT_OPTIONS.find(o => o.value === sortBy)?.label}
              </h2>
              <span className="font-display text-lg font-bold text-white/35 tabular-nums">{sortedFlat.length}</span>
            </div>
            <div className={GRID}>
              {sortedFlat.map((entry, i) => (
                <ShopItemCard key={entry.offerId ?? `flat-${i}`} entry={entry} now={now} />
              ))}
            </div>
          </section>
        )}
      </main>

      {!loading && !error && (
        <footer className="border-t border-white/6 py-6 text-center">
          <p className="text-white/30 text-xs">
            Data provided by fortnite-api.com · Not affiliated with Epic Games
          </p>
        </footer>
      )}

      {filterOpen && (
        <FilterModal
          typeCounts={typeCounts}
          selected={types}
          onToggle={toggleType}
          sortBy={sortBy}
          onSort={setSortBy}
          resultCount={filtered.length}
          onClear={clearFilters}
          onClose={closeFilter}
        />
      )}
    </div>
  )
}

export default Shop
