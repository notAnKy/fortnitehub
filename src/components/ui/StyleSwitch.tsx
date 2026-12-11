import type { ReactNode } from 'react'

// Round buttons to switch an item between its normal look and its LEGO /
// Fall Guys versions. Simple shapes drawn here (an "F", a brick, a bean),
// not the brands' official logos.

export type StyleView = 'default' | 'lego' | 'bean'

interface Props {
  hasLego: boolean
  hasBean: boolean
  value: StyleView
  onChange: (v: StyleView) => void
}

const OPTIONS: { value: StyleView; label: string; bg: string; icon: ReactNode }[] = [
  {
    value: 'default',
    label: 'Fortnite',
    bg: 'bg-[#2f9df0]',
    icon: <span className="font-display text-2xl font-extrabold leading-none text-white">F</span>,
  },
  {
    value: 'lego',
    label: 'LEGO',
    bg: 'bg-[#d6141c]',
    icon: (
      // A 2×2 brick seen from the front
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="white" aria-hidden="true">
        <rect x="6" y="4.5" width="4.5" height="3" rx="1" />
        <rect x="13.5" y="4.5" width="4.5" height="3" rx="1" />
        <rect x="3.5" y="7" width="17" height="12" rx="2" />
      </svg>
    ),
  },
  {
    value: 'bean',
    label: 'Fall Guys',
    bg: 'bg-[#ff5fa8]',
    icon: (
      // A bean with a visor
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
        <rect x="6.5" y="2.5" width="11" height="19" rx="5.5" fill="white" />
        <rect x="8.5" y="7" width="7" height="4" rx="2" fill="#ff5fa8" />
      </svg>
    ),
  },
]

const StyleSwitch = ({ hasLego, hasBean, value, onChange }: Props) => {
  const options = OPTIONS.filter(o => o.value === 'default' || (o.value === 'lego' ? hasLego : hasBean))
  if (options.length < 2) return null

  return (
    <div className="flex items-center gap-2.5" role="radiogroup" aria-label="Item version">
      {options.map(o => {
        const active = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            onClick={() => onChange(o.value)}
            className={`flex h-11 w-11 items-center justify-center rounded-full ${o.bg} outline-3 outline-offset-2 transition-[opacity,outline-color] duration-150 ${
              active ? 'outline-white opacity-100' : 'outline-transparent opacity-45 hover:opacity-80'
            }`}
          >
            {o.icon}
          </button>
        )
      })}
    </div>
  )
}

export default StyleSwitch
