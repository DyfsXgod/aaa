import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'
import { AnimatedNumber } from './AnimatedNumber'

interface StatTileProps {
  label: string
  value: string | number
  hint?: string
  icon?: LucideIcon
  tone?: 'accent' | 'blue' | 'amber' | 'rose' | 'neutral'
  className?: string
}

const tones = {
  accent: 'text-accent bg-accent/10 border-accent/15',
  blue: 'text-sky-400 bg-sky-400/10 border-sky-400/15',
  amber: 'text-amber bg-amber/10 border-amber/15',
  rose: 'text-danger bg-danger/10 border-danger/15',
  neutral: 'text-slate-300 bg-white/[0.04] border-white/[0.07]',
}

export function StatTile({ label, value, hint, icon: Icon, tone = 'neutral', className }: StatTileProps) {
  useTranslation()
  const raw = String(value).trim()
  const numeric = typeof value === 'number' ? value : Number(raw.replace(/,/g, ''))
  const isNumeric = Number.isFinite(numeric) && /^-?[\d,.]+(\.\d+)?$/.test(raw)
  const decimals = raw.includes('.') ? (raw.split('.')[1]?.length ?? 0) : 0

  return (
    <div
      className={cn(
        'card card-hover card-spotlight group flex items-center gap-3 p-4',
        tone === 'blue' && 'card-glow-cyan',
        className,
      )}
    >
      {Icon && (
        <span
          className={cn(
            'grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110',
            tones[tone],
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
      )}
      <div className="min-w-0">
        <div className="label truncate">{label}</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="tabular font-display text-xl font-extrabold tracking-tight text-white">
            {isNumeric ? (
              <AnimatedNumber value={numeric} decimals={decimals} duration={0.95} />
            ) : (
              raw
            )}
          </span>
          {hint && <span className="truncate text-[10px] text-muted">{hint}</span>}
        </div>
      </div>
    </div>
  )
}
