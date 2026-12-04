import { useEffect, type RefObject } from 'react'
import { prefersReducedMotion } from '../../lib/motion'

/**
 * Drives the hero scroll sequence through a single CSS variable. Writing to the
 * element avoids a React render per scroll event; the hero only translates,
 * scales and fades, so one variable is enough.
 */
export function useHeroExitProgress(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = ref.current
    if (!element) return

    if (prefersReducedMotion()) {
      element.style.setProperty('--hero-progress', '0')
      return
    }

    let frame = 0
    const update = () => {
      frame = 0
      const rect = element.getBoundingClientRect()
      const span = Math.max(1, Math.min(window.innerHeight, rect.height))
      const progress = Math.min(1, Math.max(0, -rect.top / span))
      element.style.setProperty('--hero-progress', progress.toFixed(3))
    }
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)

    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ref])
}
