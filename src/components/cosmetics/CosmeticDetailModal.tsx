import { useState } from 'react'
import type { Cosmetic } from '../../lib/cosmetics'
import { formatDate, formatDuration, getCosmeticBackground } from '../../lib/cosmetics'
import { useEscape } from '../../hooks/useEscape'
import StyleSwitch from '../ui/StyleSwitch'
import type { StyleView } from '../ui/StyleSwitch'

interface Props {
  item: Cosmetic
  onClose: () => void
  // When opened from the Item Shop: price and time left, shown at the bottom.
  shop?: { price: number; regularPrice: number; timeLeft: string | null }
  // When set, shows a "Copy link" button that copies this address.
  shareUrl?: string
}

const VBUCK_ICON = 'https://fortnite-api.com/images/vbuck.png'

const DIFFICULTY_PARTS: { key: string; label: string }[] = [
  { key: 'vocals', label: 'Vocals' },
  { key: 'guitar', label: 'Lead'   },
  { key: 'bass',   label: 'Bass'   },
  { key: 'drums',  label: 'Drums'  },
]

const DifficultyBar = ({ label, value }: { label: string; value: number }) => (
  <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
    <span className="text-white/45">{label}</span>
    <span className="flex gap-1" aria-label={`${value + 1} of 7`}>
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} className={`h-2.5 w-4 rounded-sm ${i <= value ? 'bg-white' : 'bg-white/12'}`} />
      ))}
    </span>
  </div>
)

const CosmeticDetailModal = ({ item, onClose, shop, shareUrl }: Props) => {
  const [view, setView] = useState<StyleView>('default')
  const [styleImage, setStyleImage] = useState<string | null>(null)
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  useEscape(true, onClose)

  const copyLink = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied('done')
    } catch {
      setCopied('failed')
    }
    setTimeout(() => setCopied('idle'), 2000)
  }

  const br = item.br
  const track = item.track
  const lego = br?.images?.lego?.large ?? br?.images?.lego?.small
  const bean = br?.images?.bean?.large ?? br?.images?.bean?.small
  const mainImage = br?.images?.featured ?? item.image

  const image =
    view === 'lego' ? lego :
    view === 'bean' ? bean :
    styleImage ?? mainImage

  // All style options across the item's variant channels.
  const styles = (br?.variants ?? []).flatMap(v => v.options.filter(o => o.image))

  const kicker = [item.rarity?.displayValue, track ? 'Jam Track' : item.typeLabel]
    .filter(Boolean)
    .join(' · ')

  const details: { label: string; value?: string }[] = track
    ? [
        { label: 'Artist', value: track.artist },
        { label: 'Album',  value: track.album },
        { label: 'Year',   value: track.releaseYear?.toString() },
        { label: 'BPM',    value: track.bpm?.toString() },
        { label: 'Length', value: formatDuration(track.duration) },
        { label: 'Genres', value: track.genres?.join(', ') },
        { label: 'Added',  value: formatDate(item.added) },
      ]
    : [
        { label: 'Set',        value: item.set },
        { label: 'Series',     value: br?.series?.value },
        { label: 'Introduced', value: item.chapter ? `Chapter ${item.chapter}, Season ${item.season}` : undefined },
        { label: 'Added',      value: formatDate(item.added) },
        { label: 'Unlock',     value: br?.unlockRequirements },
        { label: 'Note',       value: br?.customExclusiveCallout },
      ]
  const shownDetails = details.filter(d => d.value)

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
          style={{ background: getCosmeticBackground(item) }}
        >
          {image && (
            <img
              key={image}
              src={image}
              alt={item.name}
              decoding="async"
              className={`absolute inset-0 w-full h-full ${track ? 'object-cover' : 'object-contain p-4'}`}
            />
          )}

        </div>

        {/* Info side */}
        <div className="flex flex-col p-6 md:max-h-[90vh] md:overflow-y-auto">
          {(lego || bean) && (
            <div className="mb-4">
              <StyleSwitch
                hasLego={!!lego}
                hasBean={!!bean}
                value={view}
                onChange={v => { setView(v); setStyleImage(null) }}
              />
            </div>
          )}
          {kicker && (
            <p className="font-display text-sm font-bold uppercase tracking-widest text-white/45">{kicker}</p>
          )}
          <h2 className="mt-1 pr-8 font-display text-4xl font-extrabold uppercase leading-[0.95] text-white">
            {item.name}
          </h2>

          {!track && item.description && (
            <p className="mt-3 text-sm leading-relaxed text-white/70">{item.description}</p>
          )}

          {shownDetails.length > 0 && (
            <dl className="mt-5 divide-y divide-white/6 border-y border-white/6">
              {shownDetails.map(d => (
                <div key={d.label} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                  <dt className="shrink-0 text-white/45">{d.label}</dt>
                  <dd className="text-right font-semibold text-white">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {track?.difficulty && (
            <div className="mt-5">
              <h3 className="mb-1 font-display text-base font-bold uppercase tracking-wide text-white/50">Difficulty</h3>
              {DIFFICULTY_PARTS.filter(p => track.difficulty?.[p.key] !== undefined).map(p => (
                <DifficultyBar key={p.key} label={p.label} value={track.difficulty![p.key]} />
              ))}
            </div>
          )}

          {styles.length > 1 && (
            <div className="mt-5">
              <h3 className="mb-2 font-display text-base font-bold uppercase tracking-wide text-white/50">
                Styles <span className="text-white/30">{styles.length}</span>
              </h3>
              <div className="grid grid-cols-5 gap-1.5">
                {styles.slice(0, 30).map(o => {
                  const active = view === 'default' && (styleImage ?? mainImage) === o.image
                  return (
                    <button
                      key={`${o.tag}-${o.image}`}
                      title={o.name}
                      onClick={() => { setView('default'); setStyleImage(o.image) }}
                      className={`aspect-square overflow-hidden rounded-lg bg-white/5 outline-2 transition-[outline-color] ${
                        active ? 'outline-white' : 'outline-transparent hover:outline-white/50'
                      }`}
                    >
                      <img src={o.image} alt={o.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {(br?.showcaseVideo || shareUrl) && (
            <div className="mt-6 flex flex-wrap gap-2">
              {shareUrl && (
                <button
                  type="button"
                  onClick={copyLink}
                  className="rounded-lg bg-white px-4 py-2.5 font-display text-base font-bold uppercase tracking-wide text-black hover:bg-white/90"
                >
                  {copied === 'done' ? 'Link copied' : copied === 'failed' ? "Couldn't copy" : 'Copy link'}
                </button>
              )}
              {br?.showcaseVideo && (
                <a
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(br.showcaseVideo)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-white/6 px-4 py-2.5 font-display text-base font-bold uppercase tracking-wide text-white hover:bg-white/10"
                >
                  Watch preview on YouTube
                </a>
              )}
            </div>
          )}

          {shop && (
            <div className="mt-auto pt-6 flex items-end justify-between gap-3">
              <div className="flex items-center gap-2">
                <img src={VBUCK_ICON} alt="V-Bucks" className="w-6 h-6" />
                <span className="font-display text-3xl font-extrabold leading-none text-white">
                  {shop.price.toLocaleString()}
                </span>
                {shop.regularPrice > shop.price && (
                  <span className="font-display text-lg font-bold text-white/40 line-through leading-none">
                    {shop.regularPrice.toLocaleString()}
                  </span>
                )}
              </div>
              {shop.timeLeft && (
                <span className="font-display text-base font-bold uppercase text-white/50">
                  Leaves in {shop.timeLeft}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default CosmeticDetailModal
