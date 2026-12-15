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

export const stagger = (delay = 0.04, base = 0) => ({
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
