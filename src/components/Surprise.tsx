import { useEscape } from '../hooks/useEscape'
import { SURPRISE_MESSAGE as MESSAGE } from '../lib/surprise'

// Floating hearts and roses. Positions are worked out from the index so every
// render is the same (no randomness needed).
const FLOATERS = Array.from({ length: 30 }, (_, i) => ({
  symbol: ['❤️', '🌹', '💖', '🌹', '💕'][i % 5],
  left: (i * 37 + 11) % 100,
  size: 22 + ((i * 13) % 26),
  duration: 7 + ((i * 7) % 6),
  delay: -((i * 1.3) % 12),
  sway: i % 2 === 0 ? 'float-up-left' : 'float-up-right',
}))

const Surprise = ({ onClose }: { onClose: () => void }) => {
  useEscape(true, onClose)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`A message for ${MESSAGE.to}`}
      className="fixed inset-0 z-200 flex items-center justify-center overflow-hidden p-6"
      style={{ background: 'radial-gradient(circle at 50% 40%, #4a0f2a 0%, #1a0710 55%, #0b0306 100%)' }}
      onClick={onClose}
    >
      {/* Hearts and roses drifting up */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {FLOATERS.map((f, i) => (
          <span
            key={i}
            className="surprise-floater absolute bottom-0"
            style={{
              left: `${f.left}%`,
              fontSize: f.size,
              animation: `${f.sway} ${f.duration}s linear ${f.delay}s infinite`,
            }}
          >
            {f.symbol}
          </span>
        ))}
      </div>

      {/* The message */}
      <div
        className="surprise-card relative max-w-xl rounded-3xl border border-pink-300/25 bg-black/35 px-8 py-10 text-center shadow-2xl shadow-pink-900/40 backdrop-blur-md"
        onClick={e => e.stopPropagation()}
      >
        <p className="text-5xl" aria-hidden="true">🌹❤️🌹</p>
        <h2 className="mt-4 font-display text-5xl md:text-6xl font-extrabold uppercase leading-none text-pink-100">
          {MESSAGE.to}
        </h2>
        <div className="mt-5 space-y-1.5 text-lg md:text-xl leading-relaxed text-pink-50/90">
          {MESSAGE.lines.map(line => <p key={line}>{line}</p>)}
        </div>
        <p className="mt-6 font-display text-2xl font-bold uppercase tracking-wide text-pink-300">
          — {MESSAGE.from} ❤️
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-8 rounded-lg bg-pink-200 px-5 py-2.5 font-display text-base font-extrabold uppercase tracking-wide text-[#4a0f2a] hover:bg-pink-100"
        >
          Close
        </button>
      </div>
    </div>
  )
}

export default Surprise
