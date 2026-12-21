/**
 * FOOTLY 2.0 shared motion language.
 * All motion primitives and components read their timing/easing from here so
 * expressive effects stay consistent and cheap (transform/opacity first).
 */
export const easeOut = [0.22, 1, 0.36, 1] as const
export const easeSoft = [0.25, 0.1, 0.25, 1] as const
export const easeInOut = [0.65, 0, 0.35, 1] as const

export const motionDuration = {
  micro: 0.18,
  quick: 0.24,
  enter: 0.34,
  reveal: 0.42,
  page: 0.32,
  pageExit: 0.16,
  count: 0.9,
} as const

export const motionSpring = {
  snappy: { type: 'spring', stiffness: 520, damping: 40, mass: 0.7 } as const,
  indicator: { type: 'spring', stiffness: 480, damping: 38, mass: 0.75 } as const,
  soft: { type: 'spring', stiffness: 260, damping: 26, mass: 0.8 } as const,
  magnetic: { stiffness: 280, damping: 22, mass: 0.45 } as const,
  tilt: { stiffness: 190, damping: 22, mass: 0.55 } as const,
}

export const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: motionDuration.enter, delay, ease: easeOut },
  }),
}

export const stagger = (delay = 0.05, base = 0) => ({
  hidden: {},
  show: {
    transition: { staggerChildren: delay, delayChildren: base },
  },
})

export const cardHover = {
  y: -4,
  transition: { duration: motionDuration.quick, ease: easeOut },
}

export const tap = { scale: 0.985 }

export const revealViewport = { once: true, margin: '-40px' as const }

export const revealItem = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: motionDuration.reveal, ease: easeOut },
  },
}

export const pageTransition = {
  initial: { opacity: 0, y: 14, scale: 0.997 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: motionDuration.page, ease: easeOut },
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.998,
    transition: { duration: motionDuration.pageExit, ease: easeOut },
  },
}

export const tabPanel = {
  initial: { opacity: 0, y: 10, scale: 0.996 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.998 },
  transition: { duration: motionDuration.quick, ease: easeOut },
}

export const tabExitTransition = { duration: 0.12, ease: easeOut }

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
