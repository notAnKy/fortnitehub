import { memo } from 'react'
import type { Cosmetic } from '../../lib/cosmetics'
import { getCosmeticBackground } from '../../lib/cosmetics'

interface Props {
  item: Cosmetic
  isNew: boolean
  onSelect: (item: Cosmetic) => void
}

// Same look as the shop cards: art on the item's colours, name over a soft fade,
// white outline on hover. Memoised because the grid can hold thousands of cards.
const CosmeticCard = ({ item, isNew, onSelect }: Props) => (
  <button
    type="button"
    onClick={() => onSelect(item)}
    className="group relative aspect-4/5 overflow-hidden rounded-xl text-left outline-3 outline-transparent transition-[outline-color] duration-150 hover:outline-white focus-visible:outline-white"
    style={{ background: getCosmeticBackground(item) }}
  >
    {item.image && (
      <img
        src={item.image}
        alt={item.name}
        loading="lazy"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
      />
    )}

    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-black/85 via-black/35 to-transparent" />

    {isNew && (
      <span className="absolute top-2 left-2 rounded bg-[#ffe14d] px-1.5 py-0.5 font-display text-xs font-bold uppercase tracking-wide text-black">
        New
      </span>
    )}

    <div className="absolute inset-x-0 bottom-0 p-2.5">
      <p className="font-display text-sm sm:text-base font-extrabold uppercase leading-[0.95] text-white line-clamp-2">
        {item.name}
      </p>
      <p className="mt-0.5 text-[11px] sm:text-xs text-white/55 truncate">{item.typeLabel}</p>
    </div>
  </button>
)

export default memo(CosmeticCard)
