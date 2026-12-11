// Item shop data helpers: which entries to show, how to order them,
// and what each tile should display. Kept free of React so it is easy to test.
import type { ShopEntry } from '../types/fortnite'

export const DAY_MS = 86_400_000

export interface ShopSection {
  id: string
  name: string
  rank: number
  entries: ShopEntry[]
}

export interface EntryType {
  key: string
  label: string
}

const hasContent = (e: ShopEntry) =>
  !!(e.bundle?.name || e.brItems?.length || e.cars?.length ||
     e.tracks?.length || e.instruments?.length || e.legoKits?.length)

// Entries without a layout are "[VIRTUAL]" copies of offers that already
// appear in a real section, so they are dropped.
export const getVisibleEntries = (entries: ShopEntry[]) =>
  entries.filter(e => e.layout && hasContent(e))

// ── Item type (used by the filter window) ─────────────────────────────────────

const BR_TYPE_LABELS: Record<string, string> = {
  outfit: 'Outfits',
  backpack: 'Back Blings',
  pickaxe: 'Pickaxes',
  glider: 'Gliders',
  emote: 'Emotes',
  wrap: 'Wraps',
  shoe: 'Kicks',
  sidekick: 'Sidekicks',
  contrail: 'Contrails',
  loadingscreen: 'Loading Screens',
  music: 'Music',
  spray: 'Sprays',
  toy: 'Toys',
  emoji: 'Emoticons',
  pet: 'Pets',
  petcarrier: 'Pets',
}

const plural = (s: string) => (s.endsWith('s') ? s : `${s}s`)

export const getEntryType = (e: ShopEntry): EntryType => {
  if (e.bundle?.name) return { key: 'bundle', label: 'Bundles' }
  const br = e.brItems?.[0]
  if (br) {
    const key = br.type?.value ?? 'other'
    return { key, label: BR_TYPE_LABELS[key] ?? plural(br.type?.displayValue ?? 'Other') }
  }
  if (e.tracks?.length)      return { key: 'track',      label: 'Jam Tracks'  }
  if (e.instruments?.length) return { key: 'instrument', label: 'Instruments' }
  if (e.cars?.length)        return { key: 'car',        label: 'Cars'        }
  if (e.legoKits?.length)    return { key: 'legokit',    label: 'LEGO Kits'   }
  return { key: 'other', label: 'Other' }
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

export const isNewEntry = (e: ShopEntry) => e.banner?.backendValue === 'New'

export const isLeavingSoon = (e: ShopEntry, now: number) =>
  !!e.outDate && new Date(e.outDate).getTime() - now < DAY_MS

// ── Ordering ──────────────────────────────────────────────────────────────────

export const getTileSpan = (e: ShopEntry): number => {
  const m = e.tileSize?.match(/^Size_(\d+)_x_/)
  return m ? Number(m[1]) : 1
}

// Inside a section: the game's sortPriority first (higher first), then wide tiles first.
const compareInSection = (a: ShopEntry, b: ShopEntry) =>
  (b.sortPriority ?? 0) - (a.sortPriority ?? 0) || getTileSpan(b) - getTileSpan(a)

// Sections in the same order as the in-game shop: layout.rank, highest first.
export const groupIntoSections = (entries: ShopEntry[]): ShopSection[] => {
  const map = new Map<string, ShopSection & { index: number }>()
  for (const e of entries) {
    const layout = e.layout
    if (!layout) continue
    const id = layout.id ?? layout.name
    let section = map.get(id)
    if (!section) {
      section = { id, name: layout.name, rank: layout.rank ?? 0, index: layout.index ?? 999, entries: [] }
      map.set(id, section)
    }
    section.entries.push(e)
  }
  const sections = [...map.values()]
  sections.forEach(s => s.entries.sort(compareInSection))
  sections.sort((a, b) => b.rank - a.rank || a.index - b.index)
  return sections
}

// ── Tile display ──────────────────────────────────────────────────────────────

export const getEntryName = (e: ShopEntry): string =>
  e.bundle?.name ||
  e.brItems?.[0]?.name ||
  e.tracks?.[0]?.title ||
  e.cars?.[0]?.name ||
  e.instruments?.[0]?.name ||
  e.legoKits?.[0]?.name ||
  'Unknown'

export interface EntryImage {
  src: string
  // Render images are the game's own shop art: a large transparent canvas
  // with the subject in the upper part, so they are framed differently.
  isRender: boolean
}

export const getEntryImage = (e: ShopEntry): EntryImage | null => {
  const render = e.newDisplayAsset?.renderImages?.[0]?.image
  if (render) return { src: render, isRender: true }
  const br = e.brItems?.[0]
  const src =
    e.bundle?.image ||
    br?.images?.featured || br?.images?.icon || br?.images?.smallIcon ||
    e.tracks?.[0]?.albumArt ||
    e.cars?.[0]?.images?.large || e.cars?.[0]?.images?.small ||
    e.instruments?.[0]?.images?.large || e.instruments?.[0]?.images?.small ||
    e.legoKits?.[0]?.images?.large || e.legoKits?.[0]?.images?.small
  return src ? { src, isRender: false } : null
}

const hex = (c?: string) => (c ? `#${c}` : undefined)

// The in-game tile colours: color1 at the top, color3 in the middle, color2 at the bottom.
export const getTileBackground = (e: ShopEntry): string => {
  const c1 = hex(e.colors?.color1)
  const c2 = hex(e.colors?.color2)
  const c3 = hex(e.colors?.color3)
  if (c1 && c2) {
    return c3
      ? `linear-gradient(180deg, ${c1} 0%, ${c3} 55%, ${c2} 100%)`
      : `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`
  }
  return 'linear-gradient(180deg, #2a2d35 0%, #1c1e24 100%)'
}

export const formatTimeLeft = (outDate: string | undefined, now: number): string | null => {
  if (!outDate) return null
  const ms = new Date(outDate).getTime() - now
  if (ms <= 0) return null
  const d = Math.floor(ms / DAY_MS)
  const h = Math.floor((ms % DAY_MS) / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}
