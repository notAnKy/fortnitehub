// Game modes helpers. /v1/playlists is a raw dump of every playlist in the game
// files (900+): test modes, placeholders and dozens of copies of the same mode.
// This turns it into a clean list of real modes, grouped the way players know them.
import type { Playlist } from '../types/fortnite'

export interface GameMode {
  key: string
  group: string
  name: string
  description?: string
  image?: string
  teamSize: number
  teamLabel: string
  maxPlayers: number
  zeroBuild: boolean
  ranked: boolean
  tournament: boolean
  limitedTime: boolean
  firstAdded?: string
  versions: number       // how many playlist entries were merged into this mode
  source: Playlist       // representative entry, for the detail window
}

// Internal game-type codenames → the names players use. Order = page order.
export const GROUPS: { label: string; types: string[] }[] = [
  { label: 'Battle Royale',        types: ['BR', 'ZeroBuild'] },
  { label: 'Reload',               types: ['BlastBerry'] },
  { label: 'Blitz Royale',         types: ['ForbiddenFruit'] },
  { label: 'Fortnite OG',          types: ['Figment'] },
  { label: 'Ranked & Tournaments', types: ['BRArena'] },
  { label: 'Limited Time',         types: ['BRLTM'] },
  { label: 'Rocket Racing',        types: ['DelMar'] },
  { label: 'Festival',             types: ['FestivalMainStage', 'FestivalJamStage'] },
  { label: 'LEGO Fortnite',        types: ['Juno'] },
  { label: 'Party Royale',         types: ['Social'] },
]

const GROUP_BY_TYPE = new Map(GROUPS.flatMap(g => g.types.map(t => [t, g.label] as const)))

// Test builds, placeholders and dev-only playlists.
const JUNK = /test|prototype|\[ph\]|placeholder|perf|profiling|debug|^playlist_|sandbox|bluecheese/i

const RENAMES: Record<string, string> = {
  Juno: 'LEGO Fortnite',
}

// Same mode under several names in the game files.
const ALIASES: Record<string, string> = {
  'Octet': 'Teams of 8',
  'Team of 8': 'Teams of 8',
  'Zero Build Team of 8': 'Zero Build Teams of 8',
  'Zero Build Octet': 'Zero Build Teams of 8',
}

const teamLabelFor = (size: number) =>
  size <= 1 ? 'Solo' : size === 2 ? 'Duo' : size === 3 ? 'Trio' : size === 4 ? 'Squad' : `Teams of ${size}`

// "Reload - Duo" reads as just "Duo" inside the Reload group.
const cleanName = (raw: string, group: string, subName?: string) => {
  let name = RENAMES[raw] ?? raw.replace(/^Del Mar/, 'Rocket Racing')
  if ((name === 'Tournament' || name === 'Arena') && subName) name = `${subName} ${name}`
  if (name.startsWith('Ranked Reload - ')) return `Ranked ${name.slice('Ranked Reload - '.length)}`
  const prefix = `${group} - `
  if (name.startsWith(prefix)) name = name.slice(prefix.length)
  return ALIASES[name] ?? name
}

// Name, rating type and game type only: gameplay tags are misleading here
// (normal build playlists carry "Athena.Quests.NoBuild.Exclude").
const isZeroBuild = (p: Playlist) =>
  /zero build|no ?build/i.test(`${p.name} ${p.ratingType ?? ''}`) ||
  p.gameType === 'EFortGameType::ZeroBuild'

export const buildGameModes = (playlists: Playlist[]): GameMode[] => {
  const modes = new Map<string, GameMode>()

  for (const p of playlists) {
    const type = (p.gameType ?? '').replace('EFortGameType::', '')
    // Trust the name over the type when they disagree ("Blitz Royale - …" filed under Reload).
    const group =
      GROUPS.find(g => p.name.startsWith(`${g.label} - `))?.label ?? GROUP_BY_TYPE.get(type)
    if (!group) continue
    if (JUNK.test(`${p.name} ${p.subName ?? ''}`)) continue
    // Rocket Racing playlists also show up under the social type; keep the real ones.
    if (type === 'Social' && p.name.startsWith('Del Mar')) continue

    const name = cleanName(p.name, group, p.subName)
    const key = `${group}|${name.toLowerCase()}`
    const image = p.images?.showcase || p.images?.missionIcon || undefined
    const description = p.description && !JUNK.test(p.description) ? p.description : undefined
    const teamSize = p.maxSquadSize || p.maxTeamSize || 1

    const existing = modes.get(key)
    if (!existing) {
      modes.set(key, {
        key, group, name, description, image, teamSize,
        teamLabel: teamLabelFor(teamSize),
        maxPlayers: p.maxPlayers,
        zeroBuild: !!isZeroBuild(p),
        ranked: /ranked/i.test(`${p.name} ${p.ratingType ?? ''}`) || (type === 'BRArena' && /arena/i.test(p.name)),
        tournament: p.isTournament,
        limitedTime: p.isLimitedTimeMode,
        firstAdded: p.added,
        versions: 1,
        source: p,
      })
      continue
    }

    // Merge a duplicate: keep the best picture/description and the earliest date.
    existing.versions++
    if (!existing.image && image) { existing.image = image; existing.source = p }
    if (!existing.description && description) existing.description = description
    if (p.added && (!existing.firstAdded || p.added < existing.firstAdded)) existing.firstAdded = p.added
    existing.maxPlayers = Math.max(existing.maxPlayers, p.maxPlayers)
  }

  // Inside a group: smaller teams first, build before Zero Build, ranked last.
  return [...modes.values()].sort((a, b) =>
    GROUPS.findIndex(g => g.label === a.group) - GROUPS.findIndex(g => g.label === b.group) ||
    Number(a.ranked) - Number(b.ranked) ||
    a.teamSize - b.teamSize ||
    Number(a.zeroBuild) - Number(b.zeroBuild) ||
    a.name.localeCompare(b.name),
  )
}
