import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion'
import type { PointerEvent, ReactNode } from 'react'
import { clamp, motionSpring } from '../../lib/motion'
import { cn } from '../../lib/utils'

/**
 * Subtle magnetic reaction for a few large CTAs only. Pointer movement is
 * clamped to a few pixels, smoothed by a spring, ignored on touch devices and
 * disabled for prefers-reduced-motion. It never captures or delays clicks.
 */
export function Magnetic({
  children,
  className,
  strength = 0.14,
  maxOffset = 6,
}: {
  children: ReactNode
  className?: string
  strength?: number
  maxOffset?: number
}) {
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, motionSpring.magnetic)
  const sy = useSpring(y, motionSpring.magnetic)

  const canReact = () =>
    !reduce &&
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches

  function handleMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || !canReact()) return
    const rect = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - (rect.left + rect.width / 2)
    const dy = event.clientY - (rect.top + rect.height / 2)
    x.set(clamp(dx * strength, -maxOffset, maxOffset))
    y.set(clamp(dy * strength, -maxOffset, maxOffset))
  }

  function reset() {
    x.set(0)
    y.set(0)
  }

  return (
    <motion.div
      className={cn('inline-flex', className)}
      style={{ x: sx, y: sy }}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      onPointerCancel={reset}
    >
      {children}
    </motion.div>
  )
}
