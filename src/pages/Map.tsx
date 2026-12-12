import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import type { ReactNode } from 'react'
import { getMap } from '../api/fortniteApi'
import {
  GRID_COLUMNS,
  GRID_SIZE,
  buildMarkers,
  distanceMeters,
  gridCell,
  nearestMarker,
} from '../lib/map'
import type { MapData, MapMarker } from '../lib/map'

// ── Constants ────────────────────────────────────────────────────────────────

const MIN_SCALE = 1
const MAX_SCALE = 8
const FLY_SCALE = 3.2
const LANDMARKS_FROM_SCALE = 1.7   // landmarks fade in once you zoom in a bit
const MAX_PINS = 12
const PINS_KEY = 'fnhub.map.pins'

type Tool = 'none' | 'measure' | 'pin'
interface Point { u: number; v: number }
interface View { scale: number; x: number; y: number }

const START: View = { scale: 1, x: 0, y: 0 }
const clampNum = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi)

const loadPins = (): Point[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(PINS_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter(p => typeof p?.u === 'number' && typeof p?.v === 'number').slice(0, MAX_PINS) : []
  } catch {
    return []
  }
}

const formatMeters = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`)

const LABEL_SHADOW = '0 0 3px #000, 0 0 6px rgba(0,0,0,0.85), 0 2px 2px #000'

// ── Small floating UI pieces ─────────────────────────────────────────────────

const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-xl border border-white/10 bg-[#14151a]/92 backdrop-blur-md shadow-xl shadow-black/40 ${className}`}>
    {children}
  </div>
)

const Toggle = ({ label, active, onClick, title }: { label: string; active: boolean; onClick: () => void; title?: string }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    title={title}
    className={`shrink-0 rounded-lg px-3 py-1.5 font-display text-[15px] font-bold uppercase tracking-wide transition-colors ${
      active ? 'bg-white text-black' : 'text-white/65 hover:bg-white/8 hover:text-white'
    }`}
  >
    {label}
  </button>
)

// Something drawn on the map that keeps the same on-screen size at any zoom.
const Pinned = ({ at, scale, children, className = '' }: { at: Point; scale: number; children: ReactNode; className?: string }) => (
  <div
    className={`absolute ${className}`}
    style={{ left: `${at.u * 100}%`, top: `${at.v * 100}%`, transform: `translate(-50%, -50%) scale(${1 / scale})` }}
  >
    {children}
  </div>
)

// ── Page ─────────────────────────────────────────────────────────────────────

const MapPage = () => {
  const [data, setData] = useState<MapData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [imageLoaded, setImageLoaded] = useState(false)

  // Layers and tools
  const [showNamed, setShowNamed] = useState(true)
  const [showLandmarks, setShowLandmarks] = useState(true)
  const [showGrid, setShowGrid] = useState(false)
  const [tool, setTool] = useState<Tool>('none')
  const [measure, setMeasure] = useState<Point[]>([])
  const [pins, setPins] = useState<Point[]>(loadPins)

  // Search and selection
  const [search, setSearch] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hover, setHover] = useState<Point | null>(null)

  // Pan / zoom
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>(START)
  const [animate, setAnimate] = useState(false)
  const [dragging, setDragging] = useState(false)

  const viewportRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ dist: number; midX: number; midY: number } | null>(null)
  const moved = useRef(0)

  useEffect(() => {
    getMap()
      .then(setData)
      .catch(() => setError('Failed to load the map'))
  }, [])

  useEffect(() => { localStorage.setItem(PINS_KEY, JSON.stringify(pins)) }, [pins])

  const markers = useMemo(() => buildMarkers(data?.pois ?? []), [data])
  const selected = markers.find(m => m.id === selectedId) ?? null

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const obs = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const S = Math.min(size.w, size.h) * 0.96   // map size at zoom 1, with a little breathing room
  const baseX = (size.w - S) / 2
  const baseY = (size.h - S) / 2

  const clamp = useCallback((v: View): View => {
    const scale = clampNum(v.scale, MIN_SCALE, MAX_SCALE)
    const span = S * scale
    return {
      scale,
      x: clampNum(v.x, size.w * 0.35 - baseX - span, size.w * 0.65 - baseX),
      y: clampNum(v.y, size.h * 0.35 - baseY - span, size.h * 0.65 - baseY),
    }
  }, [S, size.w, size.h, baseX, baseY])

  const zoomAt = useCallback((factor: number, px: number, py: number, smooth = false) => {
    setAnimate(smooth)
    setView(v => {
      const scale = clampNum(v.scale * factor, MIN_SCALE, MAX_SCALE)
      const ratio = scale / v.scale
      return clamp({ scale, x: px - baseX - (px - baseX - v.x) * ratio, y: py - baseY - (py - baseY - v.y) * ratio })
    })
  }, [clamp, baseX, baseY])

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

  // Viewport pixel → position on the map (0–1).
  const toMap = (px: number, py: number): Point => ({
    u: (px - baseX - view.x) / (S * view.scale),
    v: (py - baseY - view.y) / (S * view.scale),
  })
  const onMap = (p: Point) => p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1

  const flyTo = useCallback((m: Point, id?: string) => {
    setAnimate(true)
    setView(v => {
      const scale = Math.max(v.scale, FLY_SCALE)
      return clamp({ scale, x: size.w / 2 - baseX - m.u * S * scale, y: size.h / 2 - baseY - m.v * S * scale })
    })
    if (id) setSelectedId(id)
  }, [clamp, size.w, size.h, baseX, baseY, S])

  // ── Pointer handling: drag, pinch, and clicks for the tools ──
  const local = (e: React.PointerEvent) => {
    const r = viewportRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-ui]')) return
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
    pointers.current.set(e.pointerId, local(e))
    moved.current = 0
    gesture.current = null
    setAnimate(false)
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const p = local(e)
    if (e.pointerType === 'mouse') {
      const m = toMap(p.x, p.y)
      setHover(onMap(m) ? m : null)
    }
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    pointers.current.set(e.pointerId, p)
    const pts = [...pointers.current.values()]

    if (pts.length === 1) {
      moved.current += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)
      setView(v => clamp({ ...v, x: v.x + p.x - prev.x, y: v.y + p.y - prev.y }))
    } else if (pts.length === 2) {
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
          return clamp({ scale, x: midX - baseX - (g.midX - baseX - v.x) * ratio, y: midY - baseY - (g.midY - baseY - v.y) * ratio })
        })
      }
      gesture.current = { dist, midX, midY }
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const wasTap = pointers.current.has(e.pointerId) && pointers.current.size === 1 && moved.current < 6
    pointers.current.delete(e.pointerId)
    gesture.current = null
    if (pointers.current.size === 0) setDragging(false)
    if (!wasTap || tool === 'none') return

    const p = local(e)
    const at = toMap(p.x, p.y)
    if (!onMap(at)) return
    if (tool === 'measure') setMeasure(prev => (prev.length >= 2 ? [at] : [...prev, at]))
    if (tool === 'pin') setPins(prev => (prev.length >= MAX_PINS ? prev : [...prev, at]))
  }

  // ── Search ──
  const q = search.trim().toLowerCase()
  const results = q
    ? markers.filter(m => m.name.toLowerCase().includes(q)).slice(0, 8)
    : []

  const choose = (m: MapMarker) => {
    if (m.kind === 'named') setShowNamed(true)
    else setShowLandmarks(true)
    flyTo(m, m.id)
    setSearch('')
    setSearchFocused(false)
  }

  const chooseTool = (t: Tool) => {
    setTool(prev => (prev === t ? 'none' : t))
    if (t === 'measure') setMeasure([])
  }

  const measureFrom = (m: MapMarker) => {
    setTool('measure')
    setMeasure([{ u: m.u, v: m.v }])
  }

  // Which labels to draw.
  const landmarksVisible = showLandmarks && view.scale >= LANDMARKS_FROM_SCALE
  const drawn = markers.filter(m =>
    m.id === selectedId ||
    (m.kind === 'named' ? showNamed : landmarksVisible),
  )

  const hoverCell = hover ? gridCell(hover.u, hover.v) : null
  const hoverNear = hover ? nearestMarker(markers, hover.u, hover.v) : null
  const measured = measure.length === 2 ? distanceMeters(measure[0], measure[1]) : null

  const transition = animate ? 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
  const cursor = tool !== 'none' ? 'cursor-crosshair' : dragging ? 'cursor-grabbing' : 'cursor-grab'

  usePageMeta({
    title: 'Fortnite Map – Interactive Battle Royale Map | FNHub',
    description: 'Interactive Fortnite Battle Royale map with every named location and landmark, the map grid, a distance tool and drop pins to plan your landing.',
  })

  return (
    <div
      ref={viewportRef}
      className={`relative h-[calc(100dvh-3.5rem)] overflow-hidden select-none touch-none bg-[#0b0c10] text-white ${cursor}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={e => {
        if (tool !== 'none' || (e.target as HTMLElement).closest('[data-ui]')) return
        const r = viewportRef.current!.getBoundingClientRect()
        zoomAt(2, e.clientX - r.left, e.clientY - r.top, true)
      }}
    >
      <h1 className="sr-only">Fortnite Battle Royale Map</h1>

      {/* ── The map ── */}
      {data && S > 0 && (
        <div
          className="absolute"
          style={{
            left: baseX, top: baseY, width: S, height: S,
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
            className="absolute inset-0 h-full w-full"
            style={{
              contentVisibility: 'visible',
              // Soft round edge, like a minimap
              maskImage: 'radial-gradient(closest-side, #000 86%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(closest-side, #000 86%, transparent 100%)',
            }}
          />

          {/* Grid */}
          {showGrid && (
            <>
              {/* Drawn in map pixels; stroke widths divided by zoom so lines stay thin. */}
              <svg className="absolute inset-0 h-full w-full pointer-events-none" viewBox={`0 0 ${S} ${S}`}>
                {Array.from({ length: GRID_SIZE - 1 }, (_, i) => ((i + 1) * S) / GRID_SIZE).map(p => (
                  <g key={p} stroke="rgba(255,255,255,0.35)" strokeWidth={1 / view.scale}>
                    <line x1={p} y1={0} x2={p} y2={S} />
                    <line x1={0} y1={p} x2={S} y2={p} />
                  </g>
                ))}
              </svg>
              {GRID_COLUMNS.map((c, i) => (
                <Pinned key={c} at={{ u: (i + 0.5) / GRID_SIZE, v: 0.02 }} scale={view.scale} className="pointer-events-none">
                  <span className="font-display text-sm font-extrabold text-white/80" style={{ textShadow: LABEL_SHADOW }}>{c}</span>
                </Pinned>
              ))}
              {Array.from({ length: GRID_SIZE }, (_, i) => (
                <Pinned key={i} at={{ u: 0.015, v: (i + 0.5) / GRID_SIZE }} scale={view.scale} className="pointer-events-none">
                  <span className="font-display text-sm font-extrabold text-white/80" style={{ textShadow: LABEL_SHADOW }}>{i + 1}</span>
                </Pinned>
              ))}
            </>
          )}

          {/* Measure line */}
          {measure.length > 0 && (
            <>
              {measure.length === 2 && (
                <svg className="absolute inset-0 h-full w-full pointer-events-none" viewBox={`0 0 ${S} ${S}`}>
                  {/* Dark outline underneath so the line reads on any terrain */}
                  <line
                    x1={measure[0].u * S} y1={measure[0].v * S} x2={measure[1].u * S} y2={measure[1].v * S}
                    stroke="rgba(0,0,0,0.6)" strokeWidth={6 / view.scale} strokeLinecap="round"
                  />
                  <line
                    x1={measure[0].u * S} y1={measure[0].v * S} x2={measure[1].u * S} y2={measure[1].v * S}
                    stroke="#00d4ff" strokeWidth={3.5 / view.scale} strokeLinecap="round"
                    strokeDasharray={`${10 / view.scale} ${7 / view.scale}`}
                  />
                </svg>
              )}
              {measure.map((p, i) => (
                <Pinned key={i} at={p} scale={view.scale} className="pointer-events-none">
                  <span className="block h-3.5 w-3.5 rounded-full border-2 border-white bg-[#00d4ff] shadow" />
                </Pinned>
              ))}
              {measured !== null && (
                <Pinned
                  at={{ u: (measure[0].u + measure[1].u) / 2, v: (measure[0].v + measure[1].v) / 2 }}
                  scale={view.scale}
                  className="pointer-events-none"
                >
                  <span className="rounded-md bg-[#00d4ff] px-2 py-0.5 font-display text-base font-extrabold text-black shadow-lg">
                    {formatMeters(measured)}
                  </span>
                </Pinned>
              )}
            </>
          )}

          {/* Your pins */}
          {pins.map((p, i) => (
            <Pinned key={`${p.u}-${p.v}-${i}`} at={p} scale={view.scale} className="pointer-events-none">
              <span className="flex h-7 w-7 -translate-y-3 items-center justify-center rounded-full rounded-br-none rotate-45 border-2 border-white bg-[#ffe14d] shadow-lg">
                <span className="-rotate-45 font-display text-sm font-extrabold text-black">{i + 1}</span>
              </span>
            </Pinned>
          ))}

          {/* Location labels */}
          {drawn.map(m => {
            const isSel = m.id === selectedId
            const named = m.kind === 'named'
            return (
              <button
                key={m.id}
                type="button"
                data-ui
                onClick={() => { if (tool === 'none') flyTo(m, m.id) }}
                className={`absolute whitespace-nowrap font-display font-extrabold uppercase leading-none transition-colors ${
                  tool !== 'none' ? 'pointer-events-none' : ''
                } ${named ? 'text-[13px] md:text-[17px]' : 'text-[11px] md:text-[13px]'} ${
                  isSel ? 'text-[#00d4ff] z-10' : named ? 'text-white hover:text-[#00d4ff]' : 'text-[#d6e4ff] hover:text-[#00d4ff]'
                }`}
                style={{
                  left: `${m.u * 100}%`,
                  top: `${m.v * 100}%`,
                  transform: `translate(-50%, -50%) scale(${1 / view.scale})`,
                  transition: animate ? `${transition}, color 150ms` : 'color 150ms',
                  textShadow: LABEL_SHADOW,
                }}
              >
                {m.name}
              </button>
            )
          })}
        </div>
      )}

      {/* ── Loading / error ── */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
          <p className="font-display text-2xl font-extrabold uppercase">Couldn't load the map</p>
          <p className="text-sm text-white/50">Try refreshing the page.</p>
        </div>
      )}
      {!error && (!data || !imageLoaded) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 pointer-events-none">
          <div className="w-10 h-10 rounded-full border-[3px] border-white/10 border-t-white animate-spin" />
          <p className="font-display text-lg font-bold uppercase tracking-wide text-white/50">Loading the map</p>
        </div>
      )}

      {/* ── Top: search + layers ── */}
      <div className="absolute inset-x-3 top-3 z-20 flex flex-col gap-2 md:flex-row md:items-start md:justify-between pointer-events-none">
        <div data-ui className="relative w-full md:w-80 pointer-events-auto">
          <Panel>
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              onKeyDown={e => {
                if (e.key === 'Enter' && results[0]) choose(results[0])
                if (e.key === 'Escape') { setSearch(''); (e.target as HTMLInputElement).blur() }
              }}
              placeholder={`Search ${markers.length || ''} locations`}
              aria-label="Search locations"
              className="w-full bg-transparent px-4 py-2.5 text-sm text-white placeholder-white/40 outline-none"
            />
          </Panel>
          {searchFocused && q && (
            <Panel className="absolute inset-x-0 top-full mt-2 overflow-hidden p-1">
              {results.length === 0 && <p className="px-3 py-2 text-sm text-white/40">No locations match</p>}
              {results.map(m => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => choose(m)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-white/8"
                >
                  <span className="truncate text-sm font-semibold text-white">{m.name}</span>
                  <span className="ml-3 shrink-0 text-xs text-white/40">
                    {m.kind === 'named' ? 'Location' : 'Landmark'} · {gridCell(m.u, m.v)}
                  </span>
                </button>
              ))}
            </Panel>
          )}
        </div>

        <Panel className="pointer-events-auto self-start p-1">
          <div data-ui className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
            <Toggle label="Locations" active={showNamed} onClick={() => setShowNamed(v => !v)} />
            <Toggle
              label="Landmarks"
              active={showLandmarks}
              onClick={() => setShowLandmarks(v => !v)}
              title="Shown once you zoom in"
            />
            <Toggle label="Grid" active={showGrid} onClick={() => setShowGrid(v => !v)} />
          </div>
        </Panel>
      </div>

      {/* ── Selected location card ── */}
      {selected && (
        <div data-ui className="absolute left-3 bottom-20 md:bottom-auto md:top-20 z-20 w-[calc(100%-1.5rem)] max-w-80">
          <Panel className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-sm font-bold uppercase tracking-widest text-[#00d4ff]">
                  {selected.kind === 'named' ? 'Named location' : 'Landmark'}
                </p>
                <h2 className="mt-0.5 font-display text-3xl font-extrabold uppercase leading-[0.95]">{selected.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close"
                className="-mr-1 -mt-1 h-8 w-8 shrink-0 rounded-full text-xl text-white/60 hover:bg-white/8 hover:text-white"
              >
                ×
              </button>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg bg-white/5 px-3 py-2">
                <dt className="text-xs text-white/45">Grid</dt>
                <dd className="font-display text-xl font-bold">{gridCell(selected.u, selected.v)}</dd>
              </div>
              <div className="rounded-lg bg-white/5 px-3 py-2">
                <dt className="text-xs text-white/45">Height</dt>
                <dd className="font-display text-xl font-bold">{selected.heightMeters} m</dd>
              </div>
            </dl>
            {markers.filter(m => m.name === selected.name).length > 1 && (
              <p className="mt-2 text-xs text-white/45">
                One of {markers.filter(m => m.name === selected.name).length} {selected.name} spots on the map.
              </p>
            )}
            <button
              type="button"
              onClick={() => measureFrom(selected)}
              className="mt-3 w-full rounded-lg bg-white/8 py-2 font-display text-base font-bold uppercase tracking-wide hover:bg-white/12"
            >
              Measure from here
            </button>
          </Panel>
        </div>
      )}

      {/* ── Bottom left: tools ── */}
      <div data-ui className="absolute bottom-3 left-3 z-20 flex flex-col items-start gap-2">
        {tool !== 'none' && (
          <Panel className="px-3 py-2 text-sm text-white/75">
            {tool === 'measure' && (measured !== null
              ? <>Distance <b className="text-white">{formatMeters(measured)}</b> · click to start again</>
              : measure.length === 1 ? 'Click the second point' : 'Click two points to measure')}
            {tool === 'pin' && (pins.length >= MAX_PINS ? `Pin limit reached (${MAX_PINS})` : 'Click the map to drop a pin')}
          </Panel>
        )}
        <Panel className="flex gap-1 p-1">
          <Toggle label="Measure" active={tool === 'measure'} onClick={() => chooseTool('measure')} />
          <Toggle label={pins.length ? `Pins ${pins.length}` : 'Pins'} active={tool === 'pin'} onClick={() => chooseTool('pin')} />
          {pins.length > 0 && <Toggle label="Clear pins" active={false} onClick={() => setPins([])} />}
        </Panel>
      </div>

      {/* ── Bottom centre: what's under the cursor ── */}
      {hoverCell && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 md:block">
          <Panel className="px-3 py-1.5 text-sm">
            <span className="font-display text-base font-extrabold">{hoverCell}</span>
            {hoverNear && <span className="text-white/55"> · near {hoverNear.name}</span>}
          </Panel>
        </div>
      )}

      {/* ── Bottom right: zoom ── */}
      <div data-ui className="absolute bottom-3 right-3 z-20">
        <Panel className="flex flex-col overflow-hidden">
          {[
            { label: '+', title: 'Zoom in', onClick: () => zoomAt(1.6, size.w / 2, size.h / 2, true) },
            { label: '−', title: 'Zoom out', onClick: () => zoomAt(1 / 1.6, size.w / 2, size.h / 2, true) },
            { label: '⟲', title: 'Reset view', onClick: () => { setAnimate(true); setView(START) } },
          ].map(b => (
            <button
              key={b.title}
              type="button"
              onClick={b.onClick}
              title={b.title}
              aria-label={b.title}
              className="h-10 w-10 border-b border-white/8 text-xl text-white/80 last:border-0 hover:bg-white/8 hover:text-white"
            >
              {b.label}
            </button>
          ))}
        </Panel>
      </div>
    </div>
  )
}

export default MapPage
