import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

interface PageHeaderProps {
  eyebrow?: string
  title: ReactNode
  description?: string
  actions?: ReactNode
  children?: ReactNode
  className?: string
}

export function PageHeader({ eyebrow, title, description, actions, children, className }: PageHeaderProps) {
  return (
    <header className={cn('mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between', className)}>
      <div className="max-w-2xl">
        {eyebrow && (
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan/15 bg-cyan/[0.04] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.22em] text-cyan">
            <span className="h-1 w-1 rounded-full bg-accent shadow-[0_0_8px_rgba(0,255,102,0.8)]" />
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.04em] text-white sm:text-[38px]">
          {title}
        </h1>
        {description && <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
