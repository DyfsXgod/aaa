import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'framer-motion'
import type { ReactNode, MouseEvent } from 'react'
import { useState } from 'react'
import { cn } from '../../lib/utils'

export function TiltCard({
  children,
  className,
  intensity = 7,
}: {
  children: ReactNode
  className?: string
  intensity?: number
}) {
  const reduce = useReducedMotion()
  const [enabled, setEnabled] = useState(false)
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const sx = useSpring(rx, { stiffness: 220, damping: 20, mass: 0.6 })
  const sy = useSpring(ry, { stiffness: 220, damping: 20, mass: 0.6 })
  const transform = useMotionTemplate`perspective(900px) rotateX(${sx}deg) rotateY(${sy}deg)`

  const canTilt = () =>
    !reduce && typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

  function onEnter() {
    if (canTilt()) setEnabled(true)
  }
  function onMove(e: MouseEvent<HTMLDivElement>) {
    if (!enabled) return
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    rx.set((0.5 - py) * intensity)
    ry.set((px - 0.5) * intensity)
  }
  function onLeave() {
    setEnabled(false)
    rx.set(0)
    ry.set(0)
  }

  return (
    <motion.div
      className={cn('transform-gpu', className)}
      style={enabled ? { transform, willChange: 'transform' } : undefined}
      onMouseEnter={onEnter}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      {children}
    </motion.div>
  )
}
