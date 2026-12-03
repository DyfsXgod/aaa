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
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition',
              active
                ? 'border-accent/30 bg-accent/10 text-accent'
                : 'border-white/[0.07] bg-white/[0.025] text-muted hover:border-white/15 hover:text-slate-200',
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span
                className={cn(
                  'tabular rounded px-1 text-[9px] font-extrabold',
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
