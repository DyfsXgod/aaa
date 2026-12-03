import type { ReactNode } from 'react'
import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/utils'

interface SectionHeaderProps {
  icon?: LucideIcon
  title: string
  subtitle?: string
  action?: { label: string; to: string }
  actionSlot?: ReactNode
  className?: string
}

export function SectionHeader({
  icon: Icon,
  title,
  subtitle,
  action,
  actionSlot,
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn('mb-5 flex items-end justify-between gap-4', className)}>
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-accent">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <div>
          <h2 className="font-display text-[17px] font-bold tracking-tight text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {actionSlot ??
        (action && (
          <Link
            to={action.to}
            className="group inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted transition hover:text-accent"
          >
            {action.label}
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        ))}
    </div>
  )
}
