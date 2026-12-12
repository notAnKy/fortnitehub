import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import { useItemShop } from '../hooks/useItemShop'
import ShopItemCard from '../components/shop/ShopItem'
import { FilterCheckbox, FilterDialog, FilterHeading, FilterOption } from '../components/ui/FilterDialog'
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
}: FilterModalProps) => (
  <FilterDialog
    title="Filter Shop"
    resultCount={resultCount}
    canClear={selected.size > 0 || sortBy !== 'shop'}
    onClear={onClear}
    onClose={onClose}
  >
    <FilterHeading first>Item type</FilterHeading>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
      {typeCounts.map(t => (
        <FilterCheckbox
          key={t.key}
          label={t.label}
          count={t.count}
          checked={selected.has(t.key)}
          onChange={() => onToggle(t.key)}
        />
      ))}
    </div>

    <FilterHeading>Sort by</FilterHeading>
    <div className="flex flex-wrap gap-2">
      {SORT_OPTIONS.map(o => (
        <FilterOption key={o.value} label={o.label} active={sortBy === o.value} onClick={() => onSort(o.value)} />
      ))}
    </div>
  </FilterDialog>
)

// ── Page ─────────────────────────────────────────────────────────────────────

// Same width and side padding for the controls bar and the item grid.
const CONTAINER = 'max-w-370 mx-auto px-4 sm:px-8 lg:px-14'

const Shop = () => {
  const { entries, loading, error } = useItemShop()
  const [tab, setTab] = useState<Tab>('all')
  const [types, setTypes] = useState<Set<string>>(() => new Set())
  const [sortBy, setSortBy] = useState<SortBy>('shop')
  const [filterOpen, setFilterOpen] = useState(false)
  // Fixed at page load: enough precision for "leaving soon" and "16d 6h left".
  const [now] = useState(() => Date.now())

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })

  const visible = useMemo(() => getVisibleEntries(entries), [entries])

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
  const closeFilter = useCallback(() => setFilterOpen(false), [])

  const activeFilterCount = types.size + (sortBy !== 'shop' ? 1 : 0)
  const showSections = sortBy === 'shop'

  const TABS: { value: Tab; label: string }[] = [
    { value: 'all',     label: 'All'          },
    { value: 'new',     label: 'New'          },
    { value: 'leaving', label: 'Leaving Soon' },
  ]

  // The shop changes at 00:00 UTC, so the date in the title follows UTC too.
  const shopDate = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  usePageMeta({
    title: `Fortnite Item Shop Today – ${shopDate} | FNHub`,
    description: `Today's Fortnite Item Shop for ${shopDate}: every skin, emote, bundle and Jam Track with V-Bucks prices, what's new and what's leaving soon. Updated daily at 00:00 UTC.`,
  })

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header (compact) ── */}
      <header className="px-4 pt-7 pb-5 md:pt-9 md:pb-6 text-center">
        <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-none">
          Fortnite Item Shop
        </h1>
        <p className="mt-1.5 font-display text-base md:text-lg font-bold uppercase tracking-wide text-[#00d4ff]">
          {today}
        </p>
      </header>

      {/* ── Controls (sticky under the navbar) ── */}
      {!loading && !error && (
        <div className="sticky top-14 z-50 bg-[#0e0f13]/95 backdrop-blur border-y border-white/6">
          <div className={`${CONTAINER} py-2.5 flex flex-wrap items-center justify-between gap-2`}>

            {/* Reset timer */}
            <p className="font-display text-base md:text-lg font-bold uppercase tracking-wide text-white/50 whitespace-nowrap">
              Resets in <ResetCountdown />
            </p>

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
      <main className={`${CONTAINER} py-8`}>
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
          <section key={section.id} className="mb-10">
            <div className="mb-3.5 flex items-baseline gap-3">
              <h2 className="font-display text-2xl md:text-3xl font-extrabold uppercase tracking-tight leading-none">
                {section.name}
              </h2>
              <span className="font-display text-base font-bold text-white/35 tabular-nums">{section.entries.length}</span>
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
            <div className="mb-3.5 flex items-baseline gap-3">
              <h2 className="font-display text-2xl md:text-3xl font-extrabold uppercase tracking-tight leading-none">
                {SORT_OPTIONS.find(o => o.value === sortBy)?.label}
              </h2>
              <span className="font-display text-base font-bold text-white/35 tabular-nums">{sortedFlat.length}</span>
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
