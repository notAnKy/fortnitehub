export interface ShopEntry {
  regularPrice: number
  finalPrice: number
  outDate?: string
  inDate?: string
  sortPriority?: number
  bundle: { name: string; info: string; image: string } | null
  banner: { value: string; intensity: string; backendValue: string } | null
  brItems?: ShopItem[]
  cars?: CarItem[]
  tracks?: TrackItem[]
  instruments?: InstrumentItem[]
  legoKits?: LegoKitItem[]
  layout?: {
    id: string
    name: string
    category: string
    index: number
    rank: number
    background?: string
  }
  // Extra fields returned by /v2/shop (not all used by the UI yet)
  offerId?: string
  devName?: string
  layoutId?: string
  offerTag?: { id: string; text: string } | null
  giftable?: boolean
  refundable?: boolean
  tileSize?: string
  tileBackgroundMaterial?: string
  displayAssetPath?: string
  newDisplayAssetPath?: string
  colors?: ShopEntryColors
  newDisplayAsset?: ShopDisplayAsset
}

export interface ShopEntryColors {
  color1?: string
  color2?: string
  color3?: string
  textBackgroundColor?: string
}

export interface ShopDisplayAsset {
  id: string
  materialInstances: unknown[]
  renderImages?: {
    productTag: string
    fileName: string
    image: string
  }[]
}

export interface ShopItem {
  id: string
  name: string
  description: string
  type: { value: string; displayValue: string }
  rarity: { value: string; displayValue: string }
  images: {
    smallIcon: string
    icon: string
    featured: string | null
    lego?: { small: string; large: string; wide?: string }
    bean?: { small: string; large: string }
  }
  series?: { value: string; image: string; colors: string[] }
  set?: { value: string; text: string }
  introduction?: { chapter: string; season: string; text: string }
  added?: string
}

export interface CarItem {
  id: string
  name: string
  description: string
  type: { value: string; displayValue: string }
  rarity: { value: string; displayValue: string }
  images: { small: string; large: string }
  added?: string
}

export interface TrackItem {
  id: string
  title: string
  artist: string
  album?: string
  releaseYear?: number
  bpm?: number
  duration?: number
  albumArt?: string
  genres?: string[]
  difficulty?: Record<string, number>
  added?: string
}

export interface InstrumentItem {
  id: string
  name: string
  description: string
  type: { value: string; displayValue: string }
  rarity: { value: string; displayValue: string }
  images: { small: string; large: string }
  added?: string
}

export interface LegoKitItem {
  id: string
  name: string
  type: { value: string; displayValue: string }
  series?: { value: string; image: string; colors: string[] }
  images: { small: string; large: string; wide?: string }
  added?: string
}

export interface Playlist {
  id: string
  name: string
  subName?: string
  description?: string
  gameType?: string
  ratingType?: string
  minPlayers: number
  maxPlayers: number
  maxTeams: number
  maxTeamSize: number
  maxSquads: number
  maxSquadSize: number
  isDefault: boolean
  isTournament: boolean
  isLimitedTimeMode: boolean
  isLargeTeamGame: boolean
  accumulateToProfileStats: boolean
  images: {
    showcase?: string
    missionIcon?: string
  }
  gameplayTags: string[]
  path: string
  added: string
}

export interface BRCosmetic {
  id: string
  name: string
  description: string
  type: {
    value: string
    displayValue: string
  }
  rarity: {
    value: string
    displayValue: string
  }
  series?: {
    value: string
    image: string
    colors: string[]
  }
  set?: {
    value: string
    text: string
  }
  introduction?: {
    chapter: string
    season: string
    text: string
  }
  images: {
    smallIcon: string
    icon: string
    featured: string | null
    lego?: {
      small: string
      large: string
    }
    bean?: {
      small: string
      large: string
    }
  }
  added: string
  shopHistory?: string[]
  variants?: CosmeticVariant[]
  showcaseVideo?: string
  unlockRequirements?: string
  customExclusiveCallout?: string
}

export interface CosmeticVariant {
  channel: string
  type?: string
  options: { tag: string; name: string; image: string }[]
}

// /v2/cosmetics: every cosmetic, split by kind.
// (lego styles and Fall Guys beans are alternate looks of BR items, so not listed here)
export interface AllCosmetics {
  br: BRCosmetic[]
  tracks: TrackItem[]
  instruments: InstrumentItem[]
  cars: CarItem[]
  legoKits: LegoKitItem[]
}

// /v2/cosmetics/new: the items added in the latest game update.
export interface NewCosmetics {
  date: string
  build: string
  previousBuild: string
  items: Partial<AllCosmetics>
}

export interface ModeStats {
  score?: number
  scorePerMin?: number
  lastModified?: string
  scorePerMatch?: number
  wins?: number
  kills?: number
  deaths?: number
  kd?: number
  matches?: number
  winRate?: number
  killsPerMatch?: number
  killsPerMin?: number
  minutesPlayed?: number
  playersOutlived?: number
  top3?: number
  top5?: number
  top6?: number
  top10?: number
  top12?: number
  top25?: number
}

export interface InputStats {
  overall?: ModeStats
  solo?: ModeStats
  duo?: ModeStats
  squad?: ModeStats
  ltm?: ModeStats
}

export interface PlayerStats {
  account: {
    id: string
    name: string
  }
  battlePass: {
    level: number
    progress: number
  }
  image?: string
  stats: {
    all?: InputStats
    keyboardMouse?: InputStats
    gamepad?: InputStats
    touch?: InputStats
  }
}

export interface NewsMotd {
  id: string
  title: string
  tabTitle: string
  body: string
  image: string
  tileImage: string
  sortingPriority: number
  hidden: boolean
  websiteUrl?: string
  videoString?: string
  videoId?: string
}

export interface NewsMessage {
  title: string
  body: string
  image: string
  adspace?: string
}

// Sections come and go: today STW only has messages and Creative is null.
export interface NewsSection {
  hash: string
  date: string
  image?: string
  motds?: NewsMotd[]
  messages?: NewsMessage[]
}

export interface NewsData {
  br: NewsSection | null
  stw: NewsSection | null
  creative: NewsSection | null
}