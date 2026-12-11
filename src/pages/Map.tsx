import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getMap } from '../api/fortniteApi'
import { MARKER_GROUPS, buildMarkers } from '../lib/map'
import type { MapData, MapMarker, MarkerKind } from '../lib/map'

const MIN_SCALE = 1
const MAX_SCALE = 8
const FLY_SCALE = 3

interface View { scale: number; x: number; y: number }
const START: View = { scale: 1, x: 0, y: 0 }

const clampNum = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi)

// ── Eye toggle (show / hide a marker group) ──────────────────────────────────

const EyeIcon = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3" />
    {!open && <path d="M4 4l16 16" strokeLinecap="round" />}
  </svg>
)

// ── Page ─────────────────────────────────────────────────────────────────────

const MapPage = () => {
  const [data, setData] = useState<MapData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [imageLoaded, setImageLoaded] = useState(false)

  const [shown, setShown] = useState<Set<MarkerKind>>(() => new Set(['named']))
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoverName, setHoverName] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false) // mobile only

  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>(START)
  const [animate, setAnimate] = useState(false)

  const [dragging, setDragging] = useState(false)

  const viewportRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ dist: number; midX: number; midY: number } | null>(null)
  const moved = useRef(0)
  const cycle = useRef<Record<string, number>>({})

  useEffect(() => {
    getMap()
      .then(d => setData(d as MapData))
      .catch(() => setError('Failed to load the map'))
  }, [])

  const markers = useMemo(() => buildMarkers(data?.pois ?? []), [data])

  // Track the map area's size; the map is a square that fits inside it.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const obs = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const S = Math.min(size.w, size.h)        // map size at zoom 1
  const baseX = (size.w - S) / 2            // where the map sits at zoom 1
  const baseY = (size.h - S) / 2

  // Keep at least part of the map on screen.
  const clamp = useCallback((v: View): View => {
    const scale = clampNum(v.scale, MIN_SCALE, MAX_SCALE)
    const span = S * scale
    return {
      scale,
      x: clampNum(v.x, size.w * 0.3 - baseX - span, size.w * 0.7 - baseX),
      y: clampNum(v.y, size.h * 0.3 - baseY - span, size.h * 0.7 - baseY),
    }
  }, [S, size.w, size.h, baseX, baseY])

  // Zoom keeping the point (px, py) of the viewport fixed under the cursor/fingers.
  const zoomAt = useCallback((factor: number, px: number, py: number, smooth = false) => {
    setAnimate(smooth)
    setView(v => {
      const scale = clampNum(v.scale * factor, MIN_SCALE, MAX_SCALE)
      const ratio = scale / v.scale
      return clamp({
        scale,
        x: px - baseX - (px - baseX - v.x) * ratio,
        y: py - baseY - (py - baseY - v.y) * ratio,
      })
    })
  }, [clamp, baseX, baseY])

  // Mouse wheel / trackpad zoom (non-passive so the page doesn't scroll).
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  // ── Drag to pan, two fingers to pinch ──
  const local = (e: React.PointerEvent) => {
    const r = viewportRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, local(e))
    moved.current = 0
    gesture.current = null
    setAnimate(false)
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    const pts = [...pointers.current.values()]

    if (pts.length === 1) {
      moved.current += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)
      setView(v => clamp({ ...v, x: v.x + p.x - prev.x, y: v.y + p.y - prev.y }))
      return
    }
    if (pts.length === 2) {
      moved.current += 10
      const [a, b] = pts
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const midX = (a.x + b.x) / 2
      const midY = (a.y + b.y) / 2
      const g = gesture.current
      if (g) {
        setView(v => {
          const scale = clampNum(v.scale * (dist / g.dist), MIN_SCALE, MAX_SCALE)
          const ratio = scale / v.scale
          return clamp({
            scale,
            x: midX - baseX - (g.midX - baseX - v.x) * ratio,
            y: midY - baseY - (g.midY - baseY - v.y) * ratio,
          })
        })
      }
      gesture.current = { dist, midX, midY }
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    gesture.current = null
    if (pointers.current.size === 0) setDragging(false)
  }

  // ── Navigation ──
  // Centre the map on a marker, zooming in if needed.
  const flyTo = useCallback((m: MapMarker) => {
    setAnimate(true)
    setView(v => {
      const scale = Math.max(v.scale, FLY_SCALE)
      return clamp({
        scale,
        x: size.w / 2 - baseX - m.u * S * scale,
        y: size.h / 2 - baseY - m.v * S * scale,
      })
    })
    setSelectedId(m.id)
  }, [clamp, size.w, size.h, baseX, baseY, S])

  const reset = () => { setAnimate(true); setView(START); setSelectedId(null) }

  // List item: names like "Infinite Ruins" appear several times; each click goes to the next one.
  const goToName = (name: string, kind: MarkerKind) => {
    const all = markers.filter(m => m.name === name && m.kind === kind)
    if (!all.length) return
    const i = (cycle.current[name] ?? -1) + 1
    cycle.current[name] = i % all.length
    setShown(prev => new Set(prev).add(kind))
    flyTo(all[i % all.length])
    setPanelOpen(false)
  }

  const toggleKind = (kind: MarkerKind) =>
    setShown(prev => {
      const next = new Set(prev)
      if (next.has(kind)) next.delete(kind)
      else next.add(kind)
      return next
    })

  // Sidebar list: names grouped (with how many times they appear), filtered by search.
  const q = search.trim().toLowerCase()
  const groups = MARKER_GROUPS.map(g => {
    const ofKind = markers.filter(m => m.kind === g.kind)
    const counts = new Map<string, number>()
    ofKind.forEach(m => counts.set(m.name, (counts.get(m.name) ?? 0) + 1))
    const names = [...counts.entries()]
      .filter(([name]) => !q || name.toLowerCase().includes(q))
      .map(([name, count]) => ({ name, count }))
    return { ...g, total: ofKind.length, names }
  })

  const visibleMarkers = markers.filter(m =>
    shown.has(m.kind) || m.id === selectedId || (q && m.name.toLowerCase().includes(q)),
  )

  const transition = animate ? 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'

  // ── Sidebar ──
  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-4 border-b border-white/6">
        <h1 className="font-display text-3xl font-extrabold uppercase leading-none tracking-tight">Battle Royale Map</h1>
        <p className="mt-1 font-display text-base font-bold uppercase tracking-wide text-[#00d4ff]">
          {markers.length ? `${markers.length} locations` : 'Loading…'}
        </p>
        <input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search locations"
          aria-label="Search locations"
          className="mt-4 w-full rounded-lg border border-transparent bg-white/6 px-3.5 py-2 text-sm text-white placeholder-white/35 outline-none focus:border-white/25"
        />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            onClick={() => setShown(new Set(MARKER_GROUPS.map(g => g.kind)))}
            className="rounded-lg bg-white/6 py-2 text-sm font-bold text-white/80 hover:bg-white/10 hover:text-white"
          >
            Show all
          </button>
          <button
            onClick={() => setShown(new Set())}
            className="rounded-lg bg-white/6 py-2 text-sm font-bold text-white/80 hover:bg-white/10 hover:text-white"
          >
            Hide all
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.15)_transparent]">
        {groups.map(g => {
          const on = shown.has(g.kind)
          return (
            <div key={g.kind} className="mb-4">
              <div className="flex items-center justify-between px-2 py-1.5">
                <p className="font-display text-lg font-extrabold uppercase tracking-wide text-white">
                  {g.label} <span className="text-white/35">{g.total}</span>
                </p>
                <button
                  onClick={() => toggleKind(g.kind)}
                  aria-label={`${on ? 'Hide' : 'Show'} ${g.label}`}
                  aria-pressed={on}
                  className={`rounded-md p-1.5 transition-colors ${on ? 'text-[#00d4ff]' : 'text-white/35 hover:text-white/70'}`}
                >
                  <EyeIcon open={on} />
                </button>
              </div>
              {g.names.length === 0 && q && <p className="px-2 py-1 text-sm text-white/35">No matches</p>}
              <ul>
                {g.names.map(n => (
                  <li key={n.name}>
                    <button
                      onClick={() => goToName(n.name, g.kind)}
                      onMouseEnter={() => setHoverName(n.name)}
                      onMouseLeave={() => setHoverName(null)}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-white/6 ${
                        markers.find(m => m.id === selectedId)?.name === n.name ? 'bg-white/8 text-white' : 'text-white/70'
                      }`}
                    >
                      <span className="truncate">{n.name}</span>
                      {n.count > 1 && <span className="ml-2 shrink-0 text-xs text-white/35">×{n.count}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>

      <p className="border-t border-white/6 px-4 py-3 text-xs text-white/30">
        Locations from fortnite-api.com · scroll to zoom, drag to move
      </p>
    </div>
  )

  return (
    <div className="relative flex h-[calc(100dvh-3.5rem)] overflow-hidden bg-[#0e0f13] text-white">

      {/* Sidebar: fixed column on desktop, slide-over panel on mobile */}
      <aside className="hidden md:block w-80 shrink-0 border-r border-white/6">{sidebar}</aside>
      {panelOpen && (
        <div className="md:hidden absolute inset-0 z-30 flex">
          <aside className="w-80 max-w-[85%] bg-[#0e0f13] border-r border-white/6">{sidebar}</aside>
          <button className="flex-1 bg-black/50" aria-label="Close locations" onClick={() => setPanelOpen(false)} />
        </div>
      )}

      {/* Map */}
      <div
        ref={viewportRef}
        className={`relative flex-1 overflow-hidden select-none touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={e => {
          const r = viewportRef.current!.getBoundingClientRect()
          zoomAt(2, e.clientX - r.left, e.clientY - r.top, true)
        }}
      >
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">Couldn't load the map</p>
            <p className="text-sm text-white/50">Try refreshing the page.</p>
          </div>
        )}

        {!error && (!data || !imageLoaded) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
            <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Loading the map</p>
          </div>
        )}

        {data && S > 0 && (
          <div
            className="absolute"
            style={{
              left: baseX,
              top: baseY,
              width: S,
              height: S,
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
              transformOrigin: '0 0',
              transition,
              opacity: imageLoaded ? 1 : 0,
            }}
          >
            <img
              src={data.images.blank}
              alt="Battle Royale map"
              draggable={false}
              onLoad={() => setImageLoaded(true)}
              className="absolute inset-0 h-full w-full rounded-lg"
              style={{ contentVisibility: 'visible' }}
            />

            {visibleMarkers.map(m => {
              const active = m.id === selectedId || m.name === hoverName
              const named = m.kind === 'named'
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => { if (moved.current < 6) flyTo(m) }}
                  className={`absolute whitespace-nowrap font-display font-extrabold uppercase leading-none ${
                    named ? 'text-[13px] md:text-[17px]' : 'text-[11px] md:text-[13px]'
                  } ${active ? 'text-[#00d4ff] z-10' : named ? 'text-white' : 'text-[#cfe0ff]'}`}
                  style={{
                    left: `${m.u * 100}%`,
                    top: `${m.v * 100}%`,
                    transform: `translate(-50%, -50%) scale(${1 / view.scale})`,
                    transition,
                    textShadow: '0 0 3px #000, 0 0 6px rgba(0,0,0,0.85), 0 2px 2px #000',
                  }}
                >
                  {m.name}
                </button>
              )
            })}
          </div>
        )}

        {/* Mobile: open the locations panel */}
        <button
          onClick={() => setPanelOpen(true)}
          className="md:hidden absolute top-3 left-3 z-20 rounded-lg bg-[#17181d]/95 px-3.5 py-2 font-display text-base font-bold uppercase tracking-wide text-white border border-white/10"
        >
          Locations
        </button>

        {/* Zoom controls */}
        <div className="absolute bottom-4 right-4 z-20 flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#17181d]/95">
          {[
            { label: '+', title: 'Zoom in',  onClick: () => zoomAt(1.6, size.w / 2, size.h / 2, true) },
            { label: '−', title: 'Zoom out', onClick: () => zoomAt(1 / 1.6, size.w / 2, size.h / 2, true) },
            { label: '⟲', title: 'Reset view', onClick: reset },
          ].map(b => (
            <button
              key={b.title}
              onClick={b.onClick}
              title={b.title}
              aria-label={b.title}
              className="h-10 w-10 text-xl text-white/80 hover:bg-white/8 hover:text-white border-b border-white/6 last:border-0"
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export default MapPage
