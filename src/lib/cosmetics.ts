// Cosmetics browser helpers: turns the different item kinds from /v2/cosmetics
// (BR items, Jam Tracks, instruments, cars, LEGO kits) into one shape the page
// can filter, sort and draw the same way. Free of React.
import type {
  AllCosmetics,
  BRCosmetic,
  CarItem,
  InstrumentItem,
  LegoKitItem,
  ShopEntry,
  TrackItem,
} from '../types/fortnite'

export type CosmeticKind = 'br' | 'track' | 'instrument' | 'car' | 'legokit'

export interface Cosmetic {
  id: string
  kind: CosmeticKind
  name: string
  description?: string
  category: string        // filter key, e.g. "outfit", "track"
  typeLabel: string       // singular label for the card, e.g. "Outfit", "Wheel"
  rarity?: { value: string; displayValue: string }
  seriesColors?: string[] // hex without '#', from the API
  set?: string            // real set name (placeholders like "Set_09" are dropped)
  chapter?: string        // introduction chapter
  season?: string
  added?: string
  image?: string
  searchText: string      // lowercased text the search box matches against
  br?: BRCosmetic
  track?: TrackItem
}

// ── Categories ────────────────────────────────────────────────────────────────

// Order of the category bar, and plural labels.
export const CATEGORIES: { key: string; label: string }[] = [
  { key: 'outfit',        label: 'Outfits'         },
  { key: 'emote',         label: 'Emotes'          },
  { key: 'pickaxe',       label: 'Pickaxes'        },
  { key: 'backpack',      label: 'Back Blings'     },
  { key: 'glider',        label: 'Gliders'         },
  { key: 'sidekick',      label: 'Sidekicks'       },
  { key: 'shoe',          label: 'Kicks'           },
  { key: 'wrap',          label: 'Wraps'           },
  { key: 'loadingscreen', label: 'Loading Screens' },
  { key: 'music',         label: 'Music'           },
  { key: 'contrail',      label: 'Contrails'       },
  { key: 'spray',         label: 'Sprays'          },
  { key: 'emoji',         label: 'Emoticons'       },
  { key: 'track',         label: 'Jam Tracks'      },
  { key: 'instrument',    label: 'Instruments'     },
  { key: 'car',           label: 'Cars'            },
  { key: 'legokit',       label: 'LEGO Kits'       },
  { key: 'aura',          label: 'Auras'           },
  { key: 'banner',        label: 'Banners'         },
  { key: 'toy',           label: 'Toys'            },
  { key: 'pet',           label: 'Pets'            },
]

// "Skin first": inside a set, outfits come first, then the rest.
const TYPE_ORDER: Record<string, number> = Object.fromEntries(
  ['outfit', 'backpack', 'pickaxe', 'glider', 'emote', 'sidekick', 'shoe', 'wrap',
   'contrail', 'loadingscreen', 'music', 'spray', 'emoji', 'banner', 'aura', 'toy',
   'pet', 'instrument', 'car', 'legokit', 'track'].map((k, i) => [k, i]),
)
const typeOrder = (c: Cosmetic) => TYPE_ORDER[c.category] ?? 50

// ── Normalising ───────────────────────────────────────────────────────────────

const realSet = (value?: string) =>
  value && !/^Set_\d+$/i.test(value) ? value : undefined

const fromBR = (x: BRCosmetic): Cosmetic => {
  const type = x.type?.value ?? 'other'
  const category = type === 'petcarrier' ? 'pet' : type
  const set = realSet(x.set?.value)
  return {
    id: x.id,
    kind: 'br',
    name: x.name,
    description: x.description,
    category,
    typeLabel: x.type?.displayValue ?? 'Item',
    rarity: x.rarity,
    seriesColors: x.series?.colors,
    set,
    chapter: x.introduction?.chapter,
    season: x.introduction?.season,
    added: x.added,
    image: x.images?.icon ?? x.images?.smallIcon ?? x.images?.featured ?? undefined,
    searchText: `${x.name} ${x.description ?? ''} ${set ?? ''}`.toLowerCase(),
    br: x,
  }
}

const fromTrack = (x: TrackItem): Cosmetic => ({
  id: x.id,
  kind: 'track',
  name: x.title,
  description: x.artist,
  category: 'track',
  typeLabel: x.artist,
  added: x.added,
  image: x.albumArt,
  searchText: `${x.title} ${x.artist} ${x.album ?? ''}`.toLowerCase(),
  track: x,
})

const fromSimple = (
  kind: 'instrument' | 'car',
  x: InstrumentItem | CarItem,
): Cosmetic => ({
  id: x.id,
  kind,
  name: x.name,
  description: x.description,
  category: kind,
  typeLabel: x.type?.displayValue ?? (kind === 'car' ? 'Car' : 'Instrument'),
  rarity: x.rarity,
  added: x.added,
  image: x.images?.large ?? x.images?.small,
  searchText: `${x.name} ${x.description ?? ''}`.toLowerCase(),
})

const fromLegoKit = (x: LegoKitItem): Cosmetic => ({
  id: x.id,
  kind: 'legokit',
  name: x.name,
  category: 'legokit',
  typeLabel: `LEGO ${x.type?.displayValue ?? 'Kit'}`,
  seriesColors: x.series?.colors,
  added: x.added,
  image: x.images?.large ?? x.images?.wide ?? x.images?.small,
  searchText: x.name.toLowerCase(),
})

// Shop offers that aren't Battle Royale items (Jam Tracks, instruments, cars,
// LEGO kits) in the same shape, so the shop can open the cosmetics detail window.
export const shopEntryToCosmetic = (e: ShopEntry): Cosmetic | null => {
  if (e.tracks?.[0]) return fromTrack(e.tracks[0])
  if (e.instruments?.[0]) return fromSimple('instrument', e.instruments[0])
  if (e.cars?.[0]) return fromSimple('car', e.cars[0])
  if (e.legoKits?.[0]) return fromLegoKit(e.legoKits[0])
  return null
}

export const normalizeCosmetics = (data: Partial<AllCosmetics>): Cosmetic[] => [
  ...(data.br ?? []).map(fromBR),
  ...(data.tracks ?? []).map(fromTrack),
  ...(data.instruments ?? []).map(x => fromSimple('instrument', x)),
  ...(data.cars ?? []).map(x => fromSimple('car', x)),
  ...(data.legoKits ?? []).map(fromLegoKit),
].filter(c => c.name)

// ── Sorting ───────────────────────────────────────────────────────────────────

export type CosmeticSort = 'newest' | 'oldest' | 'name'

export const SORT_OPTIONS: { value: CosmeticSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name',   label: 'A – Z'        },
]

const day = (c: Cosmetic) => c.added?.slice(0, 10) ?? '0000-00-00'

// Newest/oldest work like fortnite.gg: items from the same day are grouped by
// set, sets that contain an outfit come first, and inside a set the outfit
// leads, followed by its back bling, pickaxe, glider, emotes and so on.
export const sortCosmetics = (items: Cosmetic[], sort: CosmeticSort): Cosmetic[] => {
  if (sort === 'name') return [...items].sort((a, b) => a.name.localeCompare(b.name))

  const groupKey = (c: Cosmetic) => `${day(c)}|${c.set ?? ''}`
  const groupLead = new Map<string, number>()
  for (const c of items) {
    if (!c.set) continue
    const k = groupKey(c)
    groupLead.set(k, Math.min(groupLead.get(k) ?? 99, typeOrder(c)))
  }
  // Items without a set sort after the sets of their day, by type.
  const lead = (c: Cosmetic) => (c.set ? groupLead.get(groupKey(c)) ?? 99 : 100 + typeOrder(c))
  const dir = sort === 'newest' ? -1 : 1

  return [...items].sort((a, b) =>
    dir * day(a).localeCompare(day(b)) ||
    lead(a) - lead(b) ||
    (a.set ?? '').localeCompare(b.set ?? '') ||
    typeOrder(a) - typeOrder(b) ||
    a.name.localeCompare(b.name),
  )
}

// ── Card colours ──────────────────────────────────────────────────────────────

// [top, bottom] of the card gradient per rarity: muted versions of the game's colours.
const RARITY_BG: Record<string, [string, string]> = {
  common:       ['#5e6470', '#2b2f37'],
  uncommon:     ['#3d8a2c', '#173f14'],
  rare:         ['#2f7bd0', '#14386e'],
  epic:         ['#8740cc', '#3a1962'],
  legendary:    ['#d27a2c', '#713211'],
  mythic:       ['#d3ac39', '#6e5110'],
  exotic:       ['#2aaabf', '#0e5260'],
  transcendent: ['#c93c68', '#55142d'],
}

export const getCosmeticBackground = (c: Cosmetic): string => {
  const s = c.seriesColors
  if (s && s.length >= 4) return `linear-gradient(180deg, #${s[1]} 0%, #${s[3]} 100%)`
  const r = c.rarity && RARITY_BG[c.rarity.value]
  if (r) return `linear-gradient(180deg, ${r[0]} 0%, ${r[1]} 100%)`
  return 'linear-gradient(180deg, #2a2d35 0%, #1c1e24 100%)'
}

// ── Formatting ────────────────────────────────────────────────────────────────

export const formatDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : undefined

export const formatDuration = (seconds?: number) =>
  seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : undefined
