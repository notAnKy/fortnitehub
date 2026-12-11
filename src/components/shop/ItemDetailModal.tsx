import type { ShopItem } from '../../types/fortnite'
import { useEffect } from 'react'
import { getRarityStyle } from '../../lib/rarity'

interface Props {
  item: ShopItem
  onClose: () => void
}

const ItemDetailModal = ({ item, onClose }: Props) => {
  const rarity = item.rarity?.value ?? 'common'
  const { gradient } = getRarityStyle(rarity)
  const hasLego = !!(item.images?.lego?.large || item.images?.lego?.small)
  const hasBean = !!(item.images?.bean?.large || item.images?.bean?.small)
  const featuredImg = item.images?.featured ?? item.images?.icon ?? item.images?.smallIcon

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-150 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="relative bg-[#17181d] rounded-2xl overflow-hidden max-w-md w-full max-h-[90vh] overflow-y-auto border border-white/10 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Close */}
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 bg-black/45 text-white w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/65 text-2xl leading-none"
        >
          ×
        </button>

        {/* Hero image */}
        <div className={`relative bg-linear-to-b ${gradient} aspect-square`}>
          {featuredImg && (
            <img src={featuredImg} alt={item.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
          )}
          <div className="absolute bottom-3 left-3 bg-black/55 backdrop-blur px-2.5 py-0.5 rounded-md">
            <span className="font-display text-sm font-bold uppercase tracking-wide text-white">{item.rarity?.displayValue}</span>
          </div>
        </div>

        {/* Info */}
        <div className="p-5">
          <h2 className="font-display text-3xl font-extrabold uppercase leading-none text-white">{item.name}</h2>
          <p className="mt-1 text-white/50 text-sm mb-1">{item.type?.displayValue}</p>

          {item.description && (
            <p className="text-white/75 text-sm mt-3 leading-relaxed">{item.description}</p>
          )}

          <div className="mt-3 space-y-1">
            {item.set && (
              <div className="flex items-center gap-2">
                <span className="text-white/40 text-xs w-20">Set</span>
                <span className="text-white text-xs font-bold">{item.set.value}</span>
              </div>
            )}
            {item.introduction && (
              <div className="flex items-center gap-2">
                <span className="text-white/40 text-xs w-20">Introduced</span>
                <span className="text-white text-xs font-bold">{item.introduction.text}</span>
              </div>
            )}
            {item.series && (
              <div className="flex items-center gap-2">
                <span className="text-white/40 text-xs w-20">Series</span>
                <span className="text-white text-xs font-bold">{item.series.value}</span>
              </div>
            )}
          </div>

          {/* Alternate versions */}
          {(hasLego || hasBean) && (
            <div className="mt-4">
              <p className="text-gray-400 text-xs uppercase tracking-widest mb-2">Alternate Versions</p>
              <div className="flex gap-3">
                {hasLego && (
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-yellow-900/30 border border-yellow-500/30">
                      <img
                        src={item.images.lego!.large ?? item.images.lego!.small}
                        alt="LEGO version"
                        className="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <span className="text-yellow-400 text-xs font-bold">LEGO</span>
                  </div>
                )}
                {hasBean && (
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-pink-900/30 border border-pink-500/30">
                      <img
                        src={item.images.bean!.large ?? item.images.bean!.small}
                        alt="Bean version"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-pink-400 text-xs font-bold">FALL GUYS</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ItemDetailModal