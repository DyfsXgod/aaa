import { cn } from '../../lib/utils'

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
  const format = (value: number) => `${value.toFixed(decimals)}${suffix}`

  return (
    <div className={cn('group', className)}>
      <div className="flex items-start justify-between gap-3">
        <span className="tabular w-9 text-left text-xs font-semibold text-white">{format(home)}</span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</span>
        <span className="tabular w-9 text-right text-xs font-semibold text-slate-400">{format(away)}</span>
      </div>
      <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-white/[0.05]">
        <span
          className="h-full rounded-full bg-accent transition-all duration-700"
          style={{ width: `${homeWidth}%` }}
        />
        <span
          className="h-full rounded-full bg-white/25 transition-all duration-700"
          style={{ width: `${100 - homeWidth}%` }}
        />
      </div>
    </div>
  )
}
