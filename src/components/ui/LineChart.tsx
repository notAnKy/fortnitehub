import { useEffect, useId, useRef, useState } from 'react'
import { formatCompact, formatNumber } from '../../lib/islands'

// A plain SVG line chart (no chart library) with one or more lines over the
// same timestamps. The first line gets a soft filled area underneath.
// Hovering shows every line's value at that moment.

export interface ChartLine {
  label: string
  color: string
  values: (number | null)[]
}

interface Props {
  times: string[]
  lines: ChartLine[]
  // How to write a time under the chart, and in the hover box.
  axisLabel: (iso: string) => string
  hoverLabel: (iso: string) => string
  ariaLabel: string
  height?: number
}

// Round step for 4 gridlines: 250K, 500K, 1M, 2.5M…
const niceStep = (max: number) => {
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const f = raw / pow
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow
}

const PAD = { top: 14, right: 12, bottom: 28, left: 48 }

const LineChart = ({ times, lines, axisLabel, hoverLabel, ariaLabel, height = 240 }: Props) => {
  const [hover, setHover] = useState<number | null>(null)
  const gradientId = useId()
  // Draw at the real on-screen width so the axis text stays readable on phones.
  const wrap = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(720)
  const H = Math.round(Math.min(height, Math.max(180, W * 0.5)))

  const all = lines.flatMap(l => l.values).filter((v): v is number => v != null)
  const enough = times.length >= 2 && all.length >= 2

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setW(Math.max(300, Math.round(entry.contentRect.width))))
    observer.observe(el)
    return () => observer.disconnect()
  }, [enough])

  if (!enough) {
    return <p className="py-12 text-center text-sm text-white/40">Not enough data for this range yet.</p>
  }

  const step = niceStep(Math.max(...all, 4))
  const max = step * 4
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const last = times.length - 1
  const x = (i: number) => PAD.left + (i / last) * innerW
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH

  // A line can have gaps (hidden values): start a new segment after each gap.
  const path = (values: (number | null)[]) => {
    let d = ''
    let pen = false
    values.forEach((v, i) => {
      if (v == null) { pen = false; return }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    })
    return d
  }

  const first = lines[0]
  const firstPoints = first.values.map((v, i) => [i, v] as const).filter(([, v]) => v != null) as [number, number][]
  const area = firstPoints.length > 1
    ? `M${x(firstPoints[0][0])},${PAD.top + innerH} ` +
      firstPoints.map(([i, v]) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ') +
      ` L${x(firstPoints[firstPoints.length - 1][0])},${PAD.top + innerH} Z`
    : ''

  const tickCount = Math.min(5, times.length)
  const ticks = Array.from({ length: tickCount }, (_, k) => Math.round((k / (tickCount - 1)) * last))

  return (
    <div className="relative" ref={wrap}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full select-none"
        onMouseMove={e => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          setHover(Math.min(last, Math.max(0, Math.round(((px - PAD.left) / innerW) * last))))
        }}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={first.color} stopOpacity="0.3" />
            <stop offset="100%" stopColor={first.color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map(f => (
          <g key={f}>
            <line
              x1={PAD.left} x2={W - PAD.right}
              y1={PAD.top + innerH * (1 - f)} y2={PAD.top + innerH * (1 - f)}
              stroke="rgba(255,255,255,0.07)"
            />
            <text x={PAD.left - 8} y={PAD.top + innerH * (1 - f) + 4} textAnchor="end" fontSize="11" fill="rgba(255,255,255,0.4)">
              {formatCompact(max * f)}
            </text>
          </g>
        ))}

        {area && <path d={area} fill={`url(#${gradientId})`} />}
        {[...lines].reverse().map(l => (
          <path key={l.label} d={path(l.values)} fill="none" stroke={l.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        ))}

        {ticks.map((i, k) => (
          <text
            key={k}
            x={x(i)}
            y={H - 8}
            textAnchor={k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle'}
            fontSize="11"
            fill="rgba(255,255,255,0.4)"
          >
            {axisLabel(times[i])}
          </text>
        ))}

        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="rgba(255,255,255,0.25)" />
            {lines.map(l => {
              const v = l.values[hover]
              return v == null ? null : (
                <circle key={l.label} cx={x(hover)} cy={y(v)} r={4.5} fill={l.color} stroke="#0e0f13" strokeWidth={2} />
              )
            })}
          </g>
        )}
      </svg>

      {hover != null && (
        <div
          className="pointer-events-none absolute top-0 rounded-lg border border-white/10 bg-[#0e0f13]/95 px-2.5 py-1.5 shadow-lg"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            transform: `translateX(${hover < last * 0.2 ? '0' : hover > last * 0.8 ? '-100%' : '-50%'})`,
          }}
        >
          <p className="whitespace-nowrap text-[11px] text-white/50">{hoverLabel(times[hover])}</p>
          {lines.map(l => (
            <p key={l.label} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.color }} />
              <span className="font-display text-base font-extrabold leading-tight tabular-nums">{formatNumber(l.values[hover])}</span>
              {lines.length > 1 && <span className="text-[11px] text-white/50">{l.label}</span>}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

export default LineChart
