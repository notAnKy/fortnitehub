import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import { useSearchParams } from 'react-router-dom'
import { getAllCosmetics, getNewCosmetics } from '../api/fortniteApi'
import CosmeticCard from '../components/cosmetics/CosmeticCard'
import CosmeticDetailModal from '../components/cosmetics/CosmeticDetailModal'
import { FilterCheckbox, FilterDialog, FilterHeading, FilterOption } from '../components/ui/FilterDialog'
import {
  CATEGORIES,
  SORT_OPTIONS,
  normalizeCosmetics,
  sortCosmetics,
} from '../lib/cosmetics'
import type { Cosmetic, CosmeticSort } from '../lib/cosmetics'

const PAGE_SIZE = 84 // divisible by 2, 3, 4, 6 and 7 so rows stay full

const CONTAINER = 'max-w-370 mx-auto px-4 sm:px-8 lg:px-14'
const GRID = 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-2 md:gap-2.5'

interface Counted { key: string; label: string; count: number }

const countBy = (items: Cosmetic[], keyOf: (c: Cosmetic) => string | undefined, labelOf: (c: Cosmetic) => string) => {
  const map = new Map<string, Counted>()
  for (const c of items) {
    const key = keyOf(c)
    if (!key) continue
    const row = map.get(key) ?? { key, label: labelOf(c), count: 0 }
    row.count++
    map.set(key, row)
  }
  return map
}

// ── Filter window ────────────────────────────────────────────────────────────

interface FilterModalProps {
  rarities: Counted[]
  selectedRarities: Set<string>
  onToggleRarity: (key: string) => void
  chapters: string[]
  chapter: string | null
  onChapter: (c: string | null) => void
  sort: CosmeticSort
  onSort: (s: CosmeticSort) => void
  resultCount: number
  onClear: () => void
  onClose: () => void
}

const FilterModal = ({
  rarities, selectedRarities, onToggleRarity, chapters, chapter, onChapter,
  sort, onSort, resultCount, onClear, onClose,
}: FilterModalProps) => (
  <FilterDialog
    title="Filter Cosmetics"
    resultCount={resultCount}
    canClear={selectedRarities.size > 0 || chapter !== null || sort !== 'newest'}
    onClear={onClear}
    onClose={onClose}
  >
    {rarities.length > 0 && (
      <>
        <FilterHeading first>Rarity</FilterHeading>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
          {rarities.map(r => (
            <FilterCheckbox
              key={r.key}
              label={r.label}
              count={r.count}
              checked={selectedRarities.has(r.key)}
              onChange={() => onToggleRarity(r.key)}
            />
          ))}
        </div>
      </>
    )}

    {chapters.length > 0 && (
      <>
        <FilterHeading first={rarities.length === 0}>Introduced in</FilterHeading>
        <div className="flex flex-wrap gap-2">
          <FilterOption label="Any chapter" active={chapter === null} onClick={() => onChapter(null)} />
          {chapters.map(c => (
            <FilterOption key={c} label={`Chapter ${c}`} active={chapter === c} onClick={() => onChapter(c)} />
          ))}
        </div>
      </>
    )}

    <FilterHeading>Sort by</FilterHeading>
    <div className="flex flex-wrap gap-2">
      {SORT_OPTIONS.map(o => (
        <FilterOption key={o.value} label={o.label} active={sort === o.value} onClick={() => onSort(o.value)} />
      ))}
    </div>
  </FilterDialog>
)

// ── Category chip ────────────────────────────────────────────────────────────

const Chip = ({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) => (
  <button
    onClick={onClick}
    className={`shrink-0 flex items-center rounded-lg px-3 py-1.5 text-sm font-bold transition-colors ${
      active ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
    }`}
  >
    {label}
    <span className={`ml-1.5 text-xs tabular-nums ${active ? 'text-black/50' : 'text-white/35'}`}>
      {count.toLocaleString()}
    </span>
  </button>
)

// ── Page ─────────────────────────────────────────────────────────────────────

const Cosmetics = () => {
  // Phase 1: the latest additions (small, fast). Phase 2: the full library.
  const [newItems, setNewItems] = useState<Cosmetic[]>([])
  const [allItems, setAllItems] = useState<Cosmetic[] | null>(null)
  const [newLoading, setNewLoading] = useState(true)
  const [allError, setAllError] = useState<string | null>(null)

  const [category, setCategory] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [rarities, setRarities] = useState<Set<string>>(() => new Set())
  const [chapter, setChapter] = useState<string | null>(null)
  const [sort, setSort] = useState<CosmeticSort>('newest')
  const [page, setPage] = useState(1)
  const [filterOpen, setFilterOpen] = useState(false)
  // The open item lives in the address (/cosmetics?item=<id>) so it can be shared.
  const [params, setParams] = useSearchParams()
  const itemParam = params.get('item')
  const loaderRef = useRef<HTMLDivElement>(null)

  const deferredSearch = useDeferredValue(search)

  useEffect(() => {
    getNewCosmetics()
      .then(data => setNewItems(normalizeCosmetics(data.items ?? {})))
      .catch(() => { /* the full library below still loads */ })
      .finally(() => setNewLoading(false))

    getAllCosmetics()
      .then(data => setAllItems(normalizeCosmetics(data)))
      .catch(() => setAllError('Failed to load the cosmetics library'))
  }, [])

  const newIds = useMemo(() => new Set(newItems.map(c => c.id)), [newItems])
  const items = allItems ?? newItems
  const libraryLoading = allItems === null && !allError

  // Order of narrowing: search → filter window (rarity, chapter) → category.
  // The category bar counts what is left after the first two, so typing
  // "peely" shows how many Peely outfits, emotes… there are.
  const searchedAll = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase()
    return q ? items.filter(c => c.searchText.includes(q)) : items
  }, [items, deferredSearch])

  const narrowed = useMemo(() => {
    let r = searchedAll
    if (rarities.size) r = r.filter(c => c.rarity && rarities.has(c.rarity.value))
    if (chapter) r = r.filter(c => c.chapter === chapter)
    return r
  }, [searchedAll, rarities, chapter])

  // Category bar: categories with no matches are hidden (except the selected one).
  const categoryCounts = useMemo(() => {
    const map = countBy(narrowed, c => c.category, c => c.category)
    return CATEGORIES
      .filter(c => map.has(c.key) || c.key === category)
      .map(c => ({ ...c, count: map.get(c.key)?.count ?? 0 }))
  }, [narrowed, category])

  // Options for the filter window: what the search matches in this category.
  const searchedInCategory = useMemo(
    () => (category === 'all' ? searchedAll : searchedAll.filter(c => c.category === category)),
    [searchedAll, category],
  )
  const rarityOptions = useMemo(
    () => [...countBy(searchedInCategory, c => c.rarity?.value, c => c.rarity?.displayValue ?? '').values()]
      .sort((a, b) => b.count - a.count),
    [searchedInCategory],
  )
  const chapterOptions = useMemo(
    () => [...new Set(searchedInCategory.map(c => c.chapter).filter((c): c is string => !!c))]
      .sort((a, b) => Number(a) - Number(b)),
    [searchedInCategory],
  )

  const filtered = useMemo(() => {
    const r = category === 'all' ? narrowed : narrowed.filter(c => c.category === category)
    return sortCosmetics(r, sort)
  }, [narrowed, category, sort])

  const visible = useMemo(() => filtered.slice(0, page * PAGE_SIZE), [filtered, page])
  const hasMore = visible.length < filtered.length

  // Infinite scroll: load the next page when the marker below the grid shows up.
  useEffect(() => {
    const el = loaderRef.current
    if (!el || !hasMore) return
    const obs = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) setPage(p => p + 1) },
      { rootMargin: '600px 0px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [hasMore, visible.length])

  // Any change to what is shown starts again from the first page.
  // Search and filters stay when switching category, so the counts stay meaningful.
  const changeCategory = (c: string) => { setCategory(c); setPage(1) }
  const changeSearch = (q: string) => { setSearch(q); setPage(1) }
  const toggleRarity = (key: string) => {
    setRarities(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
    setPage(1)
  }
  const changeChapter = (c: string | null) => { setChapter(c); setPage(1) }
  const changeSort = (s: CosmeticSort) => { setSort(s); setPage(1) }
  const clearFilters = () => { setRarities(new Set()); setChapter(null); setSort('newest'); setPage(1) }

  const closeFilter = useCallback(() => setFilterOpen(false), [])
  // Find the item from the link: by id (what Copy link uses), or by name as a
  // friendly fallback (/cosmetics?item=Peely picks the oldest item with that name).
  const selected = useMemo(() => {
    if (!itemParam) return null
    const q = itemParam.trim().toLowerCase()
    return (
      items.find(c => c.id.toLowerCase() === q) ??
      items
        .filter(c => c.name.toLowerCase() === q)
        .sort((a, b) => (a.added ?? '').localeCompare(b.added ?? ''))[0] ??
      null
    )
  }, [items, itemParam])

  const select = useCallback((c: Cosmetic) => {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('item', c.id)
      return next
    }, { replace: true })
  }, [setParams])

  const closeDetail = useCallback(() => {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      next.delete('item')
      return next
    }, { replace: true })
  }, [setParams])

  const activeFilterCount = rarities.size + (chapter ? 1 : 0) + (sort !== 'newest' ? 1 : 0)

  // A shared item link gets its own title and description (shows in link previews and tabs).
  usePageMeta(selected
    ? {
        title: `${selected.name} – Fortnite ${selected.kind === 'track' ? 'Jam Track' : selected.typeLabel} | FNHub`,
        description: selected.kind === 'track'
          ? `${selected.name} by ${selected.track?.artist ?? 'unknown artist'}: Fortnite Jam Track details, BPM, length and difficulty.`
          : `${selected.name}${selected.rarity ? ` (${selected.rarity.displayValue})` : ''} Fortnite ${selected.typeLabel.toLowerCase()}${selected.description ? `: ${selected.description.replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '')}` : ''}. Styles, set, release date and more.`,
      }
    : {
        title: 'Fortnite Cosmetics – All Skins, Emotes, Pickaxes & Jam Tracks | FNHub',
        description: 'Browse every Fortnite cosmetic: 20,000+ skins, emotes, pickaxes, back blings, gliders, Jam Tracks, cars and LEGO kits. Search, filter by rarity and see styles.',
      })

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header ── */}
      <header className="px-4 pt-7 pb-5 md:pt-9 md:pb-6 text-center">
        <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-none">
          Fortnite Cosmetics
        </h1>
        <p className="mt-1.5 font-display text-base md:text-lg font-bold uppercase tracking-wide text-[#00d4ff]">
          {libraryLoading
            ? 'Loading the full library…'
            : `Showing ${filtered.length.toLocaleString()} cosmetics`}
        </p>
      </header>

      {/* ── Controls (sticky under the navbar) ── */}
      <div className="sticky top-14 z-50 bg-[#0e0f13]/95 backdrop-blur border-y border-white/6">
        <div className={`${CONTAINER} pt-2.5 pb-2 flex items-center gap-2`}>
          <div className="relative flex-1 sm:flex-none sm:w-80">
            <input
              type="search"
              value={search}
              onChange={e => changeSearch(e.target.value)}
              placeholder="Search by name, set or artist"
              aria-label="Search cosmetics"
              className="w-full rounded-lg bg-white/6 px-3.5 py-2 text-sm text-white placeholder-white/35 outline-none border border-transparent focus:border-white/25"
            />
          </div>
          <div className="flex-1 hidden sm:block" />
          <button
            onClick={() => setFilterOpen(true)}
            className={`shrink-0 flex items-center rounded-lg px-3.5 py-2 font-display text-base font-bold uppercase tracking-wide transition-colors ${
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

        {/* Category bar: scrolls sideways when it does not fit */}
        <div className={`${CONTAINER} pb-2.5`}>
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            <Chip label="All" count={narrowed.length} active={category === 'all'} onClick={() => changeCategory('all')} />
            {categoryCounts.map(c => (
              <Chip key={c.key} label={c.label} count={c.count} active={category === c.key} onClick={() => changeCategory(c.key)} />
            ))}
          </div>
        </div>
      </div>

      {/* ── Content ── */}
      <main className={`${CONTAINER} py-6`}>
        {newLoading && items.length === 0 && (
          <div className="flex flex-col items-center justify-center h-80 gap-4">
            <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Loading cosmetics</p>
          </div>
        )}

        {allError && (
          <p className="mb-5 rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {allError}. Showing the latest additions only. Try refreshing the page.
          </p>
        )}

        {!newLoading && filtered.length === 0 && !libraryLoading && (
          <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">Nothing matches</p>
            <button
              onClick={() => { clearFilters(); changeSearch('') }}
              className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-black hover:bg-white/90"
            >
              Clear search and filters
            </button>
          </div>
        )}

        <div className={GRID}>
          {visible.map(c => (
            <CosmeticCard key={`${c.kind}-${c.id}`} item={c} isNew={newIds.has(c.id)} onSelect={select} />
          ))}
        </div>

        <div ref={loaderRef} className="h-16 flex items-center justify-center">
          {(hasMore || libraryLoading) && visible.length > 0 && (
            <div className="w-6 h-6 rounded-full border-2 border-white/10 border-t-white/70 animate-spin" />
          )}
        </div>
      </main>

      {filterOpen && (
        <FilterModal
          rarities={rarityOptions}
          selectedRarities={rarities}
          onToggleRarity={toggleRarity}
          chapters={chapterOptions}
          chapter={chapter}
          onChapter={changeChapter}
          sort={sort}
          onSort={changeSort}
          resultCount={filtered.length}
          onClear={clearFilters}
          onClose={closeFilter}
        />
      )}

      {selected && (
        <CosmeticDetailModal
          key={selected.id}
          item={selected}
          onClose={closeDetail}
          shareUrl={`${window.location.origin}/cosmetics?item=${encodeURIComponent(selected.id)}`}
        />
      )}
    </div>
  )
}

export default Cosmetics
