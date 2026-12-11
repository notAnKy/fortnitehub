// Shared rarity → Tailwind class lookup used by every card and modal.
// Keys are the API's `rarity.value`. Series (Icon, Marvel, Gaming Legends…)
// are returned as rarities too, so they get their own colors here.
// Class strings must stay literal so Tailwind can detect them at build time.

interface RarityStyle {
  gradient: string     // background gradient (use with bg-linear-to-b)
  border: string       // solid border
  borderSoft: string   // 50% border
  borderFaint: string  // 40% border
}

const RARITY_STYLES: Record<string, RarityStyle> = {
  common:        { gradient: 'from-gray-500 to-gray-700',      border: 'border-gray-500',    borderSoft: 'border-gray-500/50',    borderFaint: 'border-gray-500/40' },
  uncommon:      { gradient: 'from-green-600 to-green-800',    border: 'border-green-500',   borderSoft: 'border-green-500/50',   borderFaint: 'border-green-500/40' },
  rare:          { gradient: 'from-blue-500 to-blue-800',      border: 'border-blue-500',    borderSoft: 'border-blue-500/50',    borderFaint: 'border-blue-500/40' },
  epic:          { gradient: 'from-purple-500 to-purple-900',  border: 'border-purple-500',  borderSoft: 'border-purple-500/50',  borderFaint: 'border-purple-500/40' },
  legendary:     { gradient: 'from-yellow-500 to-orange-700',  border: 'border-yellow-500',  borderSoft: 'border-yellow-500/50',  borderFaint: 'border-yellow-500/40' },
  mythic:        { gradient: 'from-yellow-300 to-yellow-600',  border: 'border-yellow-300',  borderSoft: 'border-yellow-300/50',  borderFaint: 'border-yellow-300/40' },
  exotic:        { gradient: 'from-teal-400 to-cyan-700',      border: 'border-cyan-400',    borderSoft: 'border-cyan-400/50',    borderFaint: 'border-cyan-400/40' },
  transcendent:  { gradient: 'from-red-500 to-pink-900',       border: 'border-pink-500',    borderSoft: 'border-pink-500/50',    borderFaint: 'border-pink-500/40' },

  // Series
  icon:          { gradient: 'from-cyan-500 to-teal-800',      border: 'border-cyan-400',    borderSoft: 'border-cyan-400/50',    borderFaint: 'border-cyan-400/40' },
  marvel:        { gradient: 'from-red-600 to-red-950',        border: 'border-red-500',     borderSoft: 'border-red-500/50',     borderFaint: 'border-red-500/40' },
  dc:            { gradient: 'from-blue-700 to-slate-900',     border: 'border-blue-600',    borderSoft: 'border-blue-600/50',    borderFaint: 'border-blue-600/40' },
  starwars:      { gradient: 'from-slate-600 to-slate-950',    border: 'border-slate-400',   borderSoft: 'border-slate-400/50',   borderFaint: 'border-slate-400/40' },
  gaminglegends: { gradient: 'from-indigo-500 to-violet-950',  border: 'border-indigo-400',  borderSoft: 'border-indigo-400/50',  borderFaint: 'border-indigo-400/40' },
  dark:          { gradient: 'from-fuchsia-700 to-purple-950', border: 'border-fuchsia-500', borderSoft: 'border-fuchsia-500/50', borderFaint: 'border-fuchsia-500/40' },
  shadow:        { gradient: 'from-zinc-600 to-zinc-950',      border: 'border-zinc-400',    borderSoft: 'border-zinc-400/50',    borderFaint: 'border-zinc-400/40' },
  slurp:         { gradient: 'from-teal-400 to-sky-800',       border: 'border-teal-400',    borderSoft: 'border-teal-400/50',    borderFaint: 'border-teal-400/40' },
  frozen:        { gradient: 'from-sky-300 to-blue-700',       border: 'border-sky-300',     borderSoft: 'border-sky-300/50',     borderFaint: 'border-sky-300/40' },
  lava:          { gradient: 'from-orange-500 to-red-900',     border: 'border-orange-500',  borderSoft: 'border-orange-500/50',  borderFaint: 'border-orange-500/40' },
}

export const getRarityStyle = (rarity?: string): RarityStyle =>
  RARITY_STYLES[rarity ?? 'common'] ?? RARITY_STYLES.common
