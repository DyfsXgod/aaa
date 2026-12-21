import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion'
import type { PointerEvent, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { motionSpring } from '../../lib/motion'
import { cn } from '../../lib/utils'
import { useMotionCapabilities } from '../motion/useMotionCapabilities'

interface TiltCardProps {
  children: ReactNode
  className?: string
  intensity?: number
}

/**
 * Very light pointer-driven 3D tilt for large interactive cards.
 * The transform is bound to spring values while engaged so leaving the card
 * returns smoothly to rest instead of snapping. Touch devices, reduced-motion
 * users and coarse pointers get a plain wrapper with no motion values or
 * composited layers.
 */
export function TiltCard(props: TiltCardProps) {
  const { motionOk } = useMotionCapabilities()
  if (!motionOk) {
    return (
      <div data-tilt="idle" className={props.className}>
        {props.children}
      </div>
    )
  }
  return <TiltCardMotion {...props} />
}

function TiltCardMotion({ children, className, intensity = 6 }: TiltCardProps) {
  const activeRef = useRef(false)
  const settleTimerRef = useRef<number | null>(null)
  const [engaged, setEngaged] = useState(false)
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const sx = useSpring(rx, motionSpring.tilt)
  const sy = useSpring(ry, motionSpring.tilt)
  const transform = useMotionTemplate`perspective(1000px) rotateX(${sx}deg) rotateY(${sy}deg)`

  const clearSettleTimer = () => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current)
      settleTimerRef.current = null
    }
  }

  useEffect(() => () => clearSettleTimer(), [])

  function onEnter(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return
    clearSettleTimer()
    activeRef.current = true
    setEngaged(true)
  }

  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (!activeRef.current || event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height
    rx.set((0.5 - py) * intensity)
    ry.set((px - 0.5) * intensity)
  }

  function onLeave() {
    if (!activeRef.current && !engaged) return
    activeRef.current = false
    rx.set(0)
    ry.set(0)
    clearSettleTimer()
    // Let the spring visually settle to rest before removing the transform.
    settleTimerRef.current = window.setTimeout(() => setEngaged(false), 520)
  }

  return (
    <motion.div
      data-tilt={engaged ? 'active' : 'idle'}
      className={cn(engaged && 'transform-gpu', className)}
      style={{ transform: engaged ? transform : 'none' }}
      onPointerEnter={onEnter}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onPointerCancel={onLeave}
    >
      {children}
    </motion.div>
  )
}
