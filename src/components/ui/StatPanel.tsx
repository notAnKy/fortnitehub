// A card with a slanted coloured tab as its header, big numbers, an optional
// progress bar and a grid of smaller numbers. Used by the Stats and Islands pages.

export interface StatItem { label: string; value: string }

const StatPanel = ({
  title, color, aside, big, small, winRate,
}: {
  title: string
  color: string
  aside?: string
  big: StatItem[]
  small?: StatItem[]
  winRate?: number
}) => (
  <section className="overflow-hidden rounded-xl border border-white/8 bg-[#17181d]">
    {/* Header: solid tab with the title, faded strip behind it */}
    <div className="flex items-stretch" style={{ background: `${color}26` }}>
      <h3
        className="py-2 pl-4 pr-8 font-display text-2xl font-extrabold uppercase leading-none tracking-wide text-white"
        style={{ background: color, clipPath: 'polygon(0 0, 100% 0, calc(100% - 16px) 100%, 0 100%)' }}
      >
        {title}
      </h3>
      {aside && (
        <p className="ml-auto self-center pr-4 font-display text-sm font-bold uppercase tracking-wide text-white/70">
          {aside}
        </p>
      )}
    </div>

    {/* Main numbers */}
    <div className={`grid grid-cols-2 ${big.length >= 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-px bg-white/5`}>
      {big.map(s => (
        <div key={s.label} className="bg-[#17181d] px-4 py-3.5">
          <p className="font-display text-3xl md:text-4xl font-extrabold leading-none tabular-nums text-white">{s.value}</p>
          <p className="mt-1.5 font-display text-sm font-bold uppercase tracking-wide" style={{ color }}>{s.label}</p>
        </div>
      ))}
    </div>

    {/* Win rate bar */}
    {winRate != null && (
      <div className="px-4 pt-3">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, winRate))}%`, background: color }} />
        </div>
      </div>
    )}

    {/* Smaller numbers */}
    {small && small.length > 0 && (
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 px-4 py-3.5">
        {small.map(s => (
          <div key={s.label}>
            <dt className="text-xs text-white/45">{s.label}</dt>
            <dd className="font-display text-lg font-bold tabular-nums text-white">{s.value}</dd>
          </div>
        ))}
      </dl>
    )}
  </section>
)

export default StatPanel
