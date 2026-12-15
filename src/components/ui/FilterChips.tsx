import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '../../lib/utils'

interface FilterOption {
  value: string
  label: string
  count?: number
}

export function FilterChips({
  options,
  value,
  onChange,
  className,
}: {
  options: FilterOption[]
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  const reduce = useReducedMotion()
  const id = useId()
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-200 active:scale-[0.98]',
              active
                ? 'border-accent/30 text-accent shadow-[0_0_0_1px_rgba(61,220,132,0.04)]'
                : 'border-white/[0.07] bg-white/[0.025] text-muted hover:border-white/15 hover:bg-white/[0.04] hover:text-slate-200',
            )}
          >
            {active && (
              <motion.span
                layoutId={`filter-chip-active-${id}`}
                className="absolute inset-0 bg-accent/10"
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{option.label}</span>
            {option.count !== undefined && (
              <span
                className={cn(
                  'tabular relative rounded px-1 text-[9px] font-extrabold transition-colors duration-200',
                  active ? 'bg-accent/15 text-accent' : 'bg-white/[0.06] text-slate-400',
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
