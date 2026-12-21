import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { easeOut, motionDuration, revealViewport } from '../../lib/motion'
import { cn } from '../../lib/utils'

export function Reveal({
  children,
  className,
  delay = 0,
  y = 16,
  blur = 0,
  scale = 1,
}: {
  children: ReactNode
  className?: string
  delay?: number
  y?: number
  blur?: number
  scale?: number
}) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  const withFilter = blur > 0
  return (
    <motion.div
      className={className}
      initial={{
        opacity: 0,
        y,
        scale,
        ...(withFilter ? { filter: `blur(${blur}px)` } : {}),
      }}
      whileInView={{
        opacity: 1,
        y: 0,
        scale: 1,
        ...(withFilter ? { filter: 'blur(0px)' } : {}),
      }}
      viewport={revealViewport}
      transition={{ duration: motionDuration.reveal, delay, ease: easeOut }}
    >
      {children}
    </motion.div>
  )
}

export function StaggerGroup({
  children,
  className,
  delay = 0,
  stagger = 0.055,
}: {
  children: ReactNode
  className?: string
  delay?: number
  stagger?: number
}) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={revealViewport}
      variants={{ hidden: {}, show: { transition: { staggerChildren: stagger, delayChildren: delay } } }}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={cn('min-w-0', className)}
      variants={{
        hidden: { opacity: 0, y: 14, scale: 0.992 },
        show: { opacity: 1, y: 0, scale: 1, transition: { duration: motionDuration.enter, ease: easeOut } },
      }}
    >
      {children}
    </motion.div>
  )
}
