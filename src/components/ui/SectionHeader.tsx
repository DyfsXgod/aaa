import type { ReactNode } from 'react'
import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/utils'

interface SectionHeaderProps {
  icon?: LucideIcon
  title: string
  titleId?: string
  subtitle?: string
  action?: { label: string; to: string }
  actionSlot?: ReactNode
  className?: string
}

export function SectionHeader({
  icon: Icon,
  title,
  titleId,
  subtitle,
  action,
  actionSlot,
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn('mb-5 flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/15 bg-[linear-gradient(145deg,rgba(0,255,102,0.1),rgba(34,211,238,0.035))] text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
        <div className="min-w-0">
          <h2 id={titleId} className="font-display text-[18px] font-extrabold leading-tight tracking-[-0.025em] text-white sm:text-[19px]">{title}</h2>
          {subtitle && <p className="mt-1 text-[11px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
      </div>
      {actionSlot ??
        (action && (
          <Link
            to={action.to}
            className="group inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition-all duration-200 hover:border-white/[0.08] hover:bg-white/[0.035] hover:text-accent sm:shrink-0"
          >
            {action.label}
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        ))}
    </div>
  )
}
