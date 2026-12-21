import { useEffect } from 'react'
import { useMotionCapabilities } from './useMotionCapabilities'

/**
 * One passive document-level pointer listener that feeds the cursor position
 * into CSS variables on the hovered `.card-spotlight`. This upgrades every
 * spotlight card without attaching listeners to each card.
 *
 * Recharts surfaces are deliberately skipped: chart hover/tooltip behaviour is
 * owned by Recharts and must not compete with a moving spotlight repaint.
 */
export function SpotlightTracker() {
  const { motionOk } = useMotionCapabilities()

  useEffect(() => {
    if (!motionOk) return
    let frame = 0
    let lastX = 0
    let lastY = 0
    let lastTarget: EventTarget | null = null

    const apply = () => {
      frame = 0
      if (!(lastTarget instanceof Element) || !lastTarget.isConnected) return
      const card = lastTarget.closest<HTMLElement>('.card-spotlight')
      if (!card) return
      const rect = card.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const x = ((lastX - rect.left) / rect.width) * 100
      const y = ((lastY - rect.top) / rect.height) * 100
      card.style.setProperty('--spot-x', `${Math.max(-10, Math.min(110, x)).toFixed(1)}%`)
      card.style.setProperty('--spot-y', `${Math.max(-10, Math.min(110, y)).toFixed(1)}%`)
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const target = event.target
      if (!(target instanceof Element)) return
      // Never repaint inside Recharts containers: keep chart hover crisp.
      if (target.closest('.recharts-wrapper')) return
      if (!target.closest('.card-spotlight')) return
      lastX = event.clientX
      lastY = event.clientY
      lastTarget = target
      if (!frame) frame = window.requestAnimationFrame(apply)
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
    }
  }, [motionOk])

  return null
}
