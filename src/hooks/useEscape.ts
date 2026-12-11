import { useEffect } from 'react'

// Calls onEscape when the Escape key is pressed while `active` is true.
// Pass a stable callback (useCallback) to avoid re-subscribing every render.
export const useEscape = (active: boolean, onEscape: () => void) => {
  useEffect(() => {
    if (!active) return
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onEscape() }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [active, onEscape])
}
