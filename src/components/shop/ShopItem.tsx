import { useState } from 'react'
import type { ShopEntry, ShopItem } from '../../types/fortnite'
import ItemDetailModal from './ItemDetailModal'
import BundleModal from './BundleModal'
import CosmeticDetailModal from '../cosmetics/CosmeticDetailModal'
import { shopEntryToCosmetic } from '../../lib/cosmetics'
import {
  formatTimeLeft,
  getEntryImage,
  getEntryName,
  getTileBackground,
  getTileSpan,
} from '../../lib/shop'

interface Props {
  entry: ShopEntry
  now: number
}

const VBUCK_ICON = 'https://fortnite-api.com/images/vbuck.png'

// The small label in the top-left corner (NEW, discounts, "Customizable"…).
const getLabel = (entry: ShopEntry) => {
  const banner = entry.banner
  if (!banner?.value) return null
  if (banner.backendValue === 'New') {
    return { text: 'New', className: 'bg-[#ffe14d] text-black' }
  }
  if (banner.backendValue === 'AmountOff') {
    return { text: banner.value, className: 'bg-white text-black' }
  }
  return { text: banner.value, className: 'bg-black/55 text-white backdrop-blur-sm' }
}

const ShopItemCard = ({ entry, now }: Props) => {
  const [showBundle, setShowBundle] = useState(false)
  const [selectedItem, setSelectedItem] = useState<ShopItem | null>(null)
  const [showOther, setShowOther] = useState(false)

  const isBundle = !!entry.bundle?.name
  const mainItem = entry.brItems?.[0] ?? null
  // Jam Tracks, instruments, cars and LEGO kits open the cosmetics detail window.
  const other = !isBundle && !mainItem ? shopEntryToCosmetic(entry) : null
  const clickable = isBundle || !!mainItem || !!other

  const name = getEntryName(entry)
  const image = getEntryImage(entry)
  const label = getLabel(entry)
  const timeLeft = formatTimeLeft(entry.outDate, now)
  const isWide = getTileSpan(entry) >= 2
  const discounted = entry.regularPrice > entry.finalPrice

  const open = () => {
    if (isBundle) setShowBundle(true)
    else if (mainItem) setSelectedItem(mainItem)
    else if (other) setShowOther(true)
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        disabled={!clickable}
        className={`group relative overflow-hidden rounded-xl text-left outline-3 outline-transparent transition-[outline-color] duration-150 enabled:hover:outline-white focus-visible:outline-white disabled:cursor-default ${
          isWide ? 'col-span-2 aspect-8/5' : 'aspect-4/5'
        }`}
        style={{ background: getTileBackground(entry) }}
      >
        {image && (
          <img
            src={image.src}
            alt={name}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04] group-disabled:group-hover:scale-100"
            style={{ objectPosition: image.isRender ? '50% 30%' : '50% 45%' }}
          />
        )}

        {/* Fade so the text stays readable on any image */}
        <div className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/90 via-black/45 to-transparent" />

        {label && (
          <span
            className={`absolute top-2 left-2 max-w-[85%] truncate rounded px-1.5 py-0.5 font-display text-xs font-bold uppercase tracking-wide ${label.className}`}
          >
            {label.text}
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 p-2.5">
          <p
            className={`font-display font-extrabold uppercase leading-[0.95] text-white line-clamp-2 ${
              isWide ? 'text-2xl' : 'text-lg'
            }`}
          >
            {name}
          </p>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <img src={VBUCK_ICON} alt="V-Bucks" className="w-3.5 h-3.5 shrink-0" />
              <span className="font-display text-base font-bold text-white leading-none">
                {entry.finalPrice.toLocaleString()}
              </span>
              {discounted && (
                <span className="font-display text-sm font-bold text-white/45 line-through leading-none">
                  {entry.regularPrice.toLocaleString()}
                </span>
              )}
            </div>
            {timeLeft && (
              <span className="shrink-0 font-display text-sm font-bold uppercase text-white/55 leading-none">
                {timeLeft}
              </span>
            )}
          </div>
        </div>
      </button>

      {showBundle && (
        <BundleModal entry={entry} onClose={() => setShowBundle(false)} />
      )}
      {selectedItem && (
        <ItemDetailModal item={selectedItem} entry={entry} onClose={() => setSelectedItem(null)} />
      )}
      {showOther && other && (
        <CosmeticDetailModal
          item={other}
          shop={{ price: entry.finalPrice, regularPrice: entry.regularPrice, timeLeft }}
          onClose={() => setShowOther(false)}
        />
      )}
    </>
  )
}

export default ShopItemCard
