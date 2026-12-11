import { useState, useEffect } from 'react'
import type { ShopEntry, ShopItem } from '../../types/fortnite'
import ItemDetailModal from './ItemDetailModal'
import { formatTimeLeft, getEntryImage, getTileBackground } from '../../lib/shop'

interface Props {
  entry: ShopEntry
  onClose: () => void
}

const VBUCK_ICON = 'https://fortnite-api.com/images/vbuck.png'

const BundleModal = ({ entry, onClose }: Props) => {
  const [selectedItem, setSelectedItem] = useState<ShopItem | null>(null)
  const [now] = useState(() => Date.now())

  // All hooks must stay above the early return below.
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedItem) setSelectedItem(null)
        else onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, selectedItem])

  const items = entry.brItems ?? []
  const name = entry.bundle?.name ?? 'Bundle'
  const info = entry.bundle?.info ?? ''
  const image = getEntryImage(entry)
  const timeLeft = formatTimeLeft(entry.outDate, now)
  const discounted = entry.regularPrice > entry.finalPrice

  if (selectedItem) {
    return <ItemDetailModal item={selectedItem} onClose={() => setSelectedItem(null)} />
  }

  return (
    <div
      className="fixed inset-0 z-150 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={name}
        className="relative w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#17181d] shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header on the bundle's own tile colours */}
        <div className="relative h-48 sm:h-60 shrink-0 overflow-hidden" style={{ background: getTileBackground(entry) }}>
          {image && (
            <img
              src={image.src}
              alt={name}
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
              style={{ objectPosition: image.isRender ? '50% 28%' : '50% 40%' }}
            />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-[#17181d] via-[#17181d]/30 to-transparent" />
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/45 text-white text-2xl leading-none hover:bg-black/65"
          >
            ×
          </button>
          <div className="absolute inset-x-0 bottom-0 px-5 pb-4">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase leading-none text-white">{name}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-lg font-bold uppercase">
              <span className="flex items-center gap-1.5 text-white">
                <img src={VBUCK_ICON} alt="V-Bucks" className="w-4.5 h-4.5" />
                {entry.finalPrice.toLocaleString()}
                {discounted && (
                  <span className="text-white/45 line-through text-base">{entry.regularPrice.toLocaleString()}</span>
                )}
              </span>
              {timeLeft && <span className="text-white/55">Leaves in {timeLeft}</span>}
            </div>
          </div>
        </div>

        {/* Items */}
        <div className="overflow-y-auto p-5 pt-3">
          <p className="mb-3 text-sm text-white/50">
            {info ? `${info} · ` : ''}{items.length} {items.length === 1 ? 'item' : 'items'} included
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {items.map((item, i) => {
              const img = item.images?.featured ?? item.images?.icon ?? item.images?.smallIcon
              return (
                <button
                  key={item.id ?? i}
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className="group overflow-hidden rounded-xl bg-white/5 text-left outline-2 outline-transparent transition-[outline-color] duration-150 hover:bg-white/8 hover:outline-white focus-visible:outline-white"
                >
                  <div className="aspect-square overflow-hidden">
                    {img && (
                      <img
                        src={img}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                      />
                    )}
                  </div>
                  <div className="px-2.5 py-2">
                    <p className="font-display text-base font-extrabold uppercase leading-tight text-white truncate">{item.name}</p>
                    <p className="text-xs text-white/45 truncate">{item.type?.displayValue}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default BundleModal
