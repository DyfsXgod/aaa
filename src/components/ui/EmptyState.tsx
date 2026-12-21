import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: { label: string; to: string }
  children?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, title, description, action, children, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'surface-elevated flex flex-col items-center justify-center overflow-hidden px-6 py-14 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 h-40 w-52 -translate-x-1/2 rounded-full bg-cyan/[0.07] blur-3xl"
      />
      <span className="relative grid h-12 w-12 place-items-center rounded-2xl border border-accent/20 bg-[linear-gradient(145deg,rgba(0,255,102,0.11),rgba(34,211,238,0.05))] text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="relative mt-4 font-display text-base font-extrabold tracking-[-0.02em] text-white">{title}</h3>
      <p className="relative mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{description}</p>
      {action && (
        <Link to={action.to} className="btn btn-primary btn-sm relative mt-5">
          {action.label}
        </Link>
      )}
      {children}
    </div>
  )
}
