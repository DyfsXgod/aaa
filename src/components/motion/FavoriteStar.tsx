import { motion, useReducedMotion } from 'framer-motion'
import { Star } from 'lucide-react'
import { cn } from '../../lib/utils'

/**
 * Small spring pop for favorite toggles. Remounting via `key` makes the pop
 * happen only when the active state actually flips, not on every rerender.
 */
export function FavoriteStar({ active, className }: { active: boolean; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.span
      key={active ? 'favorite-on' : 'favorite-off'}
      className="inline-flex"
      initial={reduce ? false : active ? { scale: 0.55, rotate: -18 } : { scale: 0.9 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 18, mass: 0.6 }}
    >
      <Star className={cn('transition-[fill,color] duration-200', active && 'fill-current', className)} />
    </motion.span>
  )
}
