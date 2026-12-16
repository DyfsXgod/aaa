import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'
import { animate, useInView, useReducedMotion } from 'framer-motion'
import { cn, formatNumber } from '../../lib/utils'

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
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-20px' })
  const reduce = useReducedMotion()
  const numeric = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
  const isNumeric = Number.isFinite(numeric) && /^-?[\d,.]+(\.\d+)?$/.test(String(value).trim())
  const decimals = String(value).includes('.') ? (String(value).split('.')[1]?.length ?? 0) : 0
  const [display, setDisplay] = useState(isNumeric ? 0 : value)

  useEffect(() => {
    if (!isNumeric) {
      setDisplay(value)
      return
    }
    if (!inView || reduce) {
      setDisplay(numeric)
      return
    }
    const controls = animate(0, numeric, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(decimals > 0 ? Number(v.toFixed(decimals)) : Math.round(v)),
    })
    return () => controls.stop()
  }, [inView, isNumeric, numeric, reduce, value, decimals])

  const rendered = isNumeric
    ? formatNumber(Number(display), decimals)
    : display

  return (
    <div ref={ref} className={cn('card group flex items-center gap-3 p-4 transition-transform duration-300 hover:-translate-y-0.5', className)}>
      {Icon && (
        <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition-transform duration-300 group-hover:scale-105', tones[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      )}
      <div className="min-w-0">
        <div className="label truncate">{label}</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="tabular font-display text-xl font-extrabold tracking-tight text-white">{rendered}</span>
          {hint && <span className="truncate text-[10px] text-muted">{hint}</span>}
        </div>
      </div>
    </div>
  )
}
