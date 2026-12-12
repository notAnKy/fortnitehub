import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import { getNews } from '../api/fortniteApi'
import { useEscape } from '../hooks/useEscape'
import type { NewsData, NewsMessage, NewsMotd, NewsSection } from '../types/fortnite'

type SectionKey = 'br' | 'stw' | 'creative'

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: 'br',       label: 'Battle Royale'  },
  { key: 'stw',      label: 'Save the World' },
  { key: 'creative', label: 'Creative'       },
]

const CONTAINER = 'max-w-370 mx-auto px-4 sm:px-8 lg:px-14'

const longDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    : null

const visibleMotds = (section?: NewsSection | null) =>
  (section?.motds ?? [])
    .filter(m => !m.hidden)
    .sort((a, b) => Number(b.sortingPriority) - Number(a.sortingPriority))

const hasContent = (section?: NewsSection | null) =>
  visibleMotds(section).length > 0 || (section?.messages?.length ?? 0) > 0

// ── Cards ────────────────────────────────────────────────────────────────────

const PlayBadge = () => (
  <span className="absolute top-3 left-3 rounded bg-black/60 px-2 py-0.5 font-display text-sm font-bold uppercase tracking-wide text-white backdrop-blur-sm">
    Video
  </span>
)

// The top story: large image with the text beside it on desktop.
const FeaturedStory = ({ motd, onOpen }: { motd: NewsMotd; onOpen: () => void }) => (
  <button
    type="button"
    onClick={onOpen}
    className="group grid w-full overflow-hidden rounded-xl border border-white/6 bg-[#17181d] text-left outline-3 outline-transparent transition-[outline-color] duration-150 hover:outline-white focus-visible:outline-white lg:grid-cols-[1.6fr_1fr]"
  >
    <div className="relative aspect-video overflow-hidden bg-white/4">
      {(motd.image || motd.tileImage) && (
        <img
          src={motd.image || motd.tileImage}
          alt={motd.title}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      )}
      {motd.videoId && <PlayBadge />}
    </div>
    <div className="flex flex-col justify-center p-5 md:p-8">
      <p className="font-display text-sm font-bold uppercase tracking-widest text-[#00d4ff]">Top story</p>
      <h2 className="mt-1.5 font-display text-3xl md:text-4xl font-extrabold uppercase leading-[0.95] text-white">
        {motd.title}
      </h2>
      {motd.body && <p className="mt-3 text-sm md:text-base leading-relaxed text-white/65 line-clamp-5">{motd.body}</p>}
      <span className="mt-5 self-start rounded-lg bg-white px-4 py-2 font-display text-base font-extrabold uppercase tracking-wide text-black">
        Read more
      </span>
    </div>
  </button>
)

const StoryCard = ({ motd, onOpen }: { motd: NewsMotd; onOpen: () => void }) => (
  <button
    type="button"
    onClick={onOpen}
    className="group flex flex-col overflow-hidden rounded-xl border border-white/6 bg-[#17181d] text-left outline-3 outline-transparent transition-[outline-color] duration-150 hover:outline-white focus-visible:outline-white"
  >
    <div className="relative aspect-video overflow-hidden bg-white/4">
      {(motd.tileImage || motd.image) && (
        <img
          src={motd.tileImage || motd.image}
          alt={motd.title}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
      )}
      {motd.videoId && <PlayBadge />}
    </div>
    <div className="p-4">
      <h3 className="font-display text-xl font-extrabold uppercase leading-[0.95] text-white">{motd.title}</h3>
      {motd.body && <p className="mt-2 text-sm leading-relaxed text-white/55 line-clamp-3">{motd.body}</p>}
    </div>
  </button>
)

const MessageCard = ({ msg }: { msg: NewsMessage }) => (
  <div className="flex gap-4 rounded-xl border border-white/6 bg-[#17181d] p-4">
    {msg.image && (
      <img
        src={msg.image}
        alt=""
        loading="lazy"
        decoding="async"
        className="h-20 w-20 shrink-0 rounded-lg object-cover"
      />
    )}
    <div className="min-w-0">
      <h3 className="font-display text-lg font-extrabold uppercase leading-tight text-white">{msg.title}</h3>
      {msg.body && <p className="mt-1 text-sm leading-relaxed text-white/55">{msg.body}</p>}
    </div>
  </div>
)

// ── Article window ───────────────────────────────────────────────────────────

const ArticleModal = ({ motd, onClose }: { motd: NewsMotd; onClose: () => void }) => {
  useEscape(true, onClose)
  const image = motd.image || motd.tileImage

  return (
    <div
      className="fixed inset-0 z-150 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={motd.title}
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#17181d] shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/45 text-white text-2xl leading-none hover:bg-black/65"
        >
          ×
        </button>

        {motd.videoId ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(motd.videoId)}`}
            title={motd.title}
            className="aspect-video w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : image ? (
          <img src={image} alt={motd.title} decoding="async" className="aspect-video w-full object-cover" />
        ) : null}

        <div className="p-6 md:p-8">
          {motd.tabTitle && motd.tabTitle !== motd.title && (
            <p className="font-display text-sm font-bold uppercase tracking-widest text-white/45">{motd.tabTitle}</p>
          )}
          <h2 className="mt-1 pr-8 font-display text-3xl md:text-4xl font-extrabold uppercase leading-[0.95] text-white">
            {motd.title}
          </h2>
          {motd.body && (
            <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-white/70">{motd.body}</p>
          )}
          {motd.websiteUrl && (
            <a
              href={motd.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-block rounded-lg bg-white px-4 py-2.5 font-display text-base font-extrabold uppercase tracking-wide text-black hover:bg-white/90"
            >
              Read on fortnite.com
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

const News = () => {
  const [news, setNews] = useState<NewsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<SectionKey | null>(null)
  const [selected, setSelected] = useState<NewsMotd | null>(null)

  useEffect(() => {
    getNews()
      .then(setNews)
      .catch(() => setError('Failed to load the news'))
      .finally(() => setLoading(false))
  }, [])

  // Only offer tabs for sections that have something in them right now.
  const available = useMemo(
    () => SECTIONS.filter(s => hasContent(news?.[s.key])),
    [news],
  )
  const active = picked ?? available[0]?.key ?? 'br'
  const section = news?.[active]
  const motds = visibleMotds(section)
  const [featured, ...rest] = motds
  const messages = section?.messages ?? []
  const updated = longDate(section?.date)

  const closeArticle = useCallback(() => setSelected(null), [])

  usePageMeta({
    title: 'Fortnite News – Latest Updates & Announcements | FNHub',
    description: 'The latest Fortnite news straight from the game: new seasons, events, game modes and announcements for Battle Royale and Save the World.',
  })

  return (
    <div className="min-h-screen bg-[#0e0f13] text-white">

      {/* ── Header ── */}
      <header className="px-4 pt-7 pb-5 md:pt-9 md:pb-6 text-center">
        <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-none">
          Fortnite News
        </h1>
        <p className="mt-1.5 font-display text-base md:text-lg font-bold uppercase tracking-wide text-[#00d4ff]">
          {updated ? `Updated ${updated}` : 'The latest from the island'}
        </p>

        {available.length > 1 && (
          <div className="mt-4 flex justify-center gap-1.5">
            {available.map(s => (
              <button
                key={s.key}
                onClick={() => setPicked(s.key)}
                className={`rounded-lg px-3.5 py-2 text-sm font-bold transition-colors ${
                  active === s.key ? 'bg-white text-black' : 'bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className={`${CONTAINER} pb-12`}>
        {loading && (
          <div className="flex flex-col items-center justify-center h-80 gap-4">
            <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Loading the news</p>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center h-64 gap-2 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">Couldn't load the news</p>
            <p className="text-sm text-white/50">Try refreshing the page.</p>
          </div>
        )}

        {!loading && !error && (
          <>
            {featured && <FeaturedStory motd={featured} onOpen={() => setSelected(featured)} />}

            {rest.length > 0 && (
              <>
                <h2 className="mt-10 mb-3.5 font-display text-2xl md:text-3xl font-extrabold uppercase tracking-tight leading-none">
                  More news
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {rest.map(m => (
                    <StoryCard key={m.id} motd={m} onOpen={() => setSelected(m)} />
                  ))}
                </div>
              </>
            )}

            {messages.length > 0 && (
              <>
                <h2 className={`${motds.length ? 'mt-10' : ''} mb-3.5 font-display text-2xl md:text-3xl font-extrabold uppercase tracking-tight leading-none`}>
                  Announcements
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {messages.map((m, i) => <MessageCard key={`${m.title}-${i}`} msg={m} />)}
                </div>
              </>
            )}

            {!featured && messages.length === 0 && (
              <p className="py-16 text-center text-sm text-white/40">No news right now. Check back after the next update.</p>
            )}
          </>
        )}
      </main>

      {selected && <ArticleModal motd={selected} onClose={closeArticle} />}
    </div>
  )
}

export default News
