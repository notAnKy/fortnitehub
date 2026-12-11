import type { ReactNode } from 'react'
import { useEscape } from '../../hooks/useEscape'

// Shared filter window used by the Shop and Cosmetics pages:
// title, close button, scrollable body, and Clear / Show N items buttons.

interface FilterDialogProps {
  title: string
  resultCount: number
  canClear: boolean
  onClear: () => void
  onClose: () => void
  children: ReactNode
}

export const FilterDialog = ({
  title, resultCount, canClear, onClear, onClose, children,
}: FilterDialogProps) => {
  useEscape(true, onClose)

  return (
    <div
      className="fixed inset-0 z-150 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-white/10 bg-[#17181d]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 sm:px-7 pt-5 sm:pt-7 pb-4">
          <h2 className="font-display text-3xl font-extrabold uppercase text-white">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full text-white/60 hover:text-white hover:bg-white/8 text-2xl leading-none"
          >
            ×
          </button>
        </div>

        <div className="overflow-y-auto px-5 sm:px-7">{children}</div>

        <div className="grid grid-cols-2 gap-3 px-5 sm:px-7 pt-5 pb-5 sm:pb-7">
          <button
            onClick={onClear}
            disabled={!canClear}
            className="rounded-xl py-3 font-display text-xl font-extrabold uppercase bg-white/6 text-white/80 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-white/6"
          >
            Clear
          </button>
          <button
            onClick={onClose}
            className="rounded-xl py-3 font-display text-xl font-extrabold uppercase bg-white text-black hover:bg-white/90"
          >
            Show {resultCount.toLocaleString()} {resultCount === 1 ? 'item' : 'items'}
          </button>
        </div>
      </div>
    </div>
  )
}

export const FilterHeading = ({ children, first }: { children: ReactNode; first?: boolean }) => (
  <h3 className={`font-display text-lg font-bold uppercase tracking-wide text-white/50 mb-3 ${first ? '' : 'mt-6'}`}>
    {children}
  </h3>
)

interface CheckboxProps {
  label: string
  count?: number
  checked: boolean
  onChange: () => void
}

export const FilterCheckbox = ({ label, count, checked, onChange }: CheckboxProps) => (
  <label className="flex items-center gap-3 rounded-lg px-2 py-2 cursor-pointer hover:bg-white/4 select-none">
    <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
    <span
      className={`flex w-5 h-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#00d4ff] ${
        checked ? 'bg-white border-white' : 'border-white/30'
      }`}
    >
      {checked && (
        <svg viewBox="0 0 12 12" className="w-3 h-3 text-black" fill="none" stroke="currentColor" strokeWidth={2.5}>
          <path d="M2 6.5l2.5 2.5L10 3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
    <span className="text-sm font-semibold text-white">
      {label}
      {count !== undefined && <span className="text-white/40 tabular-nums"> [{count.toLocaleString()}]</span>}
    </span>
  </label>
)

interface OptionProps {
  label: string
  active: boolean
  onClick: () => void
}

export const FilterOption = ({ label, active, onClick }: OptionProps) => (
  <button
    onClick={onClick}
    className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
      active ? 'bg-white text-black' : 'bg-white/6 text-white/70 hover:bg-white/10 hover:text-white'
    }`}
  >
    {label}
  </button>
)
