import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '../../lib/utils'

/**
 * Orbit loader built from transform-only motion. Under reduced motion the
 * ring stays static with a steady accent dot.
 */
export function Spinner({
  className,
  label,
}: {
  className?: string
  label?: string
}) {
  const reduce = useReducedMotion()
  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      className={cn('relative inline-grid h-4 w-4 shrink-0 place-items-center', className)}
    >
      <span aria-hidden="true" className="absolute inset-0 rounded-full border border-white/10" />
      <motion.span
        aria-hidden="true"
        className="absolute inset-0 rounded-full border-2 border-transparent border-r-cyan/70 border-t-accent"
        animate={reduce ? undefined : { rotate: 360 }}
        transition={reduce ? undefined : { duration: 0.85, ease: 'linear', repeat: Infinity }}
      />
      <span aria-hidden="true" className="h-1 w-1 rounded-full bg-accent shadow-[0_0_8px_rgba(0,255,102,0.9)]" />
    </span>
  )
}
