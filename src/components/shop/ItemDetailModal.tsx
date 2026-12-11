import { useEffect, useState } from 'react'
import type { ShopEntry, ShopItem } from '../../types/fortnite'
import { getRarityStyle } from '../../lib/rarity'
import { formatTimeLeft, getEntryImage, getTileBackground } from '../../lib/shop'

interface Props {
  item: ShopItem
  // The shop offer the item was opened from, when it is sold on its own.
  // Gives the window the tile colours, official art, price and time left.
  entry?: ShopEntry
  onClose: () => void
}

type View = 'default' | 'lego' | 'bean'

const VBUCK_ICON = 'https://fortnite-api.com/images/vbuck.png'

const formatDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : null

const ItemDetailModal = ({ item, entry, onClose }: Props) => {
  const [view, setView] = useState<View>('default')
  const [now] = useState(() => Date.now())

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  const { gradient } = getRarityStyle(item.rarity?.value)
  const lego = item.images?.lego?.large ?? item.images?.lego?.small
  const bean = item.images?.bean?.large ?? item.images?.bean?.small

  const entryImage = entry ? getEntryImage(entry) : null
  const defaultImage = entryImage?.src ?? item.images?.featured ?? item.images?.icon ?? item.images?.smallIcon
  const image = view === 'lego' ? lego : view === 'bean' ? bean : defaultImage
  const isRender = view === 'default' && !!entryImage?.isRender

  const views: { value: View; label: string }[] = [
    { value: 'default', label: 'Default' },
    ...(lego ? [{ value: 'lego' as View, label: 'LEGO' }] : []),
    ...(bean ? [{ value: 'bean' as View, label: 'Fall Guys' }] : []),
  ]

  const details = [
    // Unannounced sets come through as placeholders like "Set_09": hide those.
    { label: 'Set',        value: item.set?.value && !/^Set_\d+$/i.test(item.set.value) ? item.set.value : undefined },
    { label: 'Series',     value: item.series?.value },
    { label: 'Introduced', value: item.introduction ? `Chapter ${item.introduction.chapter}, Season ${item.introduction.season}` : undefined },
    { label: 'Released',   value: formatDate(item.added) },
  ].filter(d => d.value)

  const timeLeft = entry ? formatTimeLeft(entry.outDate, now) : null
  const discounted = !!entry && entry.regularPrice > entry.finalPrice

  return (
    <div
      className="fixed inset-0 z-150 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto md:overflow-hidden rounded-2xl border border-white/10 bg-[#17181d] shadow-2xl md:grid md:grid-cols-[1.1fr_1fr]"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/45 text-white text-2xl leading-none hover:bg-black/65"
        >
          ×
        </button>

        {/* Image side */}
        <div
          className="relative aspect-square md:aspect-auto md:min-h-120 overflow-hidden"
          style={entry ? { background: getTileBackground(entry) } : undefined}
        >
          {!entry && (
            <>
              <div className="absolute inset-0 bg-[#1c1e24]" />
              <div className={`absolute inset-0 bg-linear-to-b ${gradient} opacity-45`} />
            </>
          )}
          {image && (
            <img
              key={image}
              src={image}
              alt={item.name}
              decoding="async"
              className={`absolute inset-0 w-full h-full ${isRender ? 'object-cover' : 'object-contain p-4'}`}
              style={isRender ? { objectPosition: '50% 25%' } : undefined}
            />
          )}

          {views.length > 1 && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1 rounded-lg bg-black/55 p-1 backdrop-blur-sm">
              {views.map(v => (
                <button
                  key={v.value}
                  onClick={() => setView(v.value)}
                  className={`rounded-md px-3 py-1 font-display text-sm font-bold uppercase tracking-wide transition-colors ${
                    view === v.value ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info side */}
        <div className="flex flex-col p-6 md:overflow-y-auto">
          <p className="font-display text-sm font-bold uppercase tracking-widest text-white/45">
            {item.rarity?.displayValue}{item.type?.displayValue ? ` · ${item.type.displayValue}` : ''}
          </p>
          <h2 className="mt-1 pr-8 font-display text-4xl font-extrabold uppercase leading-[0.95] text-white">
            {item.name}
          </h2>

          {item.description && (
            <p className="mt-3 text-sm leading-relaxed text-white/70">{item.description}</p>
          )}

          {details.length > 0 && (
            <dl className="mt-5 divide-y divide-white/6 border-y border-white/6">
              {details.map(d => (
                <div key={d.label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                  <dt className="text-white/45">{d.label}</dt>
                  <dd className="text-right font-semibold text-white">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {entry && (
            <div className="mt-auto pt-6 flex items-end justify-between gap-3">
              <div className="flex items-center gap-2">
                <img src={VBUCK_ICON} alt="V-Bucks" className="w-6 h-6" />
                <span className="font-display text-3xl font-extrabold leading-none text-white">
                  {entry.finalPrice.toLocaleString()}
                </span>
                {discounted && (
                  <span className="font-display text-lg font-bold text-white/40 line-through leading-none">
                    {entry.regularPrice.toLocaleString()}
                  </span>
                )}
              </div>
              {timeLeft && (
                <span className="font-display text-base font-bold uppercase text-white/50">
                  Leaves in {timeLeft}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ItemDetailModal
