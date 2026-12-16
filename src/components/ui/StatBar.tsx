import { motion, useReducedMotion } from 'framer-motion'
import { cn, formatNumber } from '../../lib/utils'
import { easeOut } from '../../lib/motion'

interface StatBarProps {
  label: string
  home: number
  away: number
  suffix?: string
  decimals?: number
  className?: string
}

export function StatBar({ label, home, away, suffix = '', decimals = 0, className }: StatBarProps) {
  const total = home + away || 1
  const homeWidth = (home / total) * 100
  const format = (value: number) => `${formatNumber(value, decimals)}${suffix}`
  const reduce = useReducedMotion()

  return (
    <div className={cn('group', className)}>
      <div className="flex items-start justify-between gap-3">
        <span className="tabular w-9 text-left text-xs font-semibold text-white transition-colors duration-300 group-hover:text-accent">{format(home)}</span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</span>
        <span className="tabular w-9 text-right text-xs font-semibold text-slate-400 transition-colors duration-300 group-hover:text-slate-200">{format(away)}</span>
      </div>
      <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-white/[0.05]">
        <motion.span
          className="h-full rounded-full bg-accent"
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${homeWidth}%` }}
          transition={{ duration: 0.7, ease: easeOut }}
        />
        <motion.span
          className="h-full rounded-full bg-white/25"
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${100 - homeWidth}%` }}
          transition={{ duration: 0.7, ease: easeOut, delay: 0.05 }}
        />
      </div>
    </div>
  )
}
