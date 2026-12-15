export const easeOut = [0.22, 1, 0.36, 1] as const
export const easeSoft = [0.25, 0.1, 0.25, 1] as const

export const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, delay, ease: easeOut },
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
  transition: { duration: 0.22, ease: easeOut },
}

export const tap = { scale: 0.985 }

export const revealViewport = { once: true, margin: '-40px' as const }

export const revealItem = {
  hidden: { opacity: 0, y: 18, filter: 'blur(6px)' },
  show: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.5, ease: easeOut },
  },
}

export const pageTransition = {
  initial: { opacity: 0, y: 14, scale: 0.992, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -8, scale: 0.998, filter: 'blur(3px)' },
}

