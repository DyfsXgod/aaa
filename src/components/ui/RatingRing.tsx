import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '../../lib/utils'
import { easeOut } from '../../lib/motion'
import { AnimatedNumber } from './AnimatedNumber'

export function RatingRing({
  rating,
  size = 64,
  className,
}: {
  rating: number
  size?: number
  className?: string
}) {
  const stroke = Math.max(3, size * 0.075)
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const progress = Math.min(1, Math.max(0, rating / 10))
  const color = rating >= 8 ? '#3ddc84' : rating >= 7 ? '#fbbf24' : '#fb7185'
  const reduce = useReducedMotion()

  return (
    <span className={cn('relative inline-grid place-items-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={reduce ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - progress) }}
          transition={{ duration: 0.9, ease: easeOut, delay: 0.1 }}
          style={{ filter: `drop-shadow(0 0 6px ${color}66)` }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center" style={{ fontSize: size * 0.29 }}>
        <AnimatedNumber
          value={rating}
          decimals={1}
          duration={1}
          className="tabular font-display font-extrabold tracking-tight text-white"
        />
      </span>
    </span>
  )
}
