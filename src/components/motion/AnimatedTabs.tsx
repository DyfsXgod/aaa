import { motion, useReducedMotion, type Variants } from 'framer-motion'
import type { KeyboardEvent, ReactNode } from 'react'
import { easeOut, motionSpring, tabExitTransition, tabPanel } from '../../lib/motion'
import { cn } from '../../lib/utils'

/**
 * Shared sliding indicator for tabs/filters. The `border-orbit` class adds a
 * slow light sweep around the active pill only.
 */
export function TabIndicator({
  layoutId,
  className,
  orbit = true,
}: {
  layoutId: string
  className?: string
  orbit?: boolean
}) {
  const reduce = useReducedMotion()
  return (
    <motion.span
      layoutId={layoutId}
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 rounded-xl bg-accent/10 ring-1 ring-inset ring-accent/20',
        orbit && 'border-orbit',
        className,
      )}
      transition={reduce ? { duration: 0 } : motionSpring.indicator}
    />
  )
}

const panelEnter: Variants = {
  initial: tabPanel.initial,
  animate: { ...tabPanel.animate, transition: { duration: 0.24, ease: easeOut } },
  exit: { ...tabPanel.exit, transition: tabExitTransition },
}

/** Tab content transition driven by the shared motion tokens (no blur filters). */
export function TabPanel({
  children,
  className,
  id,
  role = 'tabpanel',
  'aria-labelledby': ariaLabelledBy,
}: {
  children: ReactNode
  className?: string
  id?: string
  role?: string
  'aria-labelledby'?: string
}) {
  const reduce = useReducedMotion()
  if (reduce) {
    return (
      <div className={className} id={id} role={role} aria-labelledby={ariaLabelledBy}>
        {children}
      </div>
    )
  }
  return (
    <motion.div
      variants={panelEnter}
      initial="initial"
      animate="animate"
      exit="exit"
      className={className}
      id={id}
      role={role}
      aria-labelledby={ariaLabelledBy}
    >
      {children}
    </motion.div>
  )
}

/**
 * Roving keyboard support for role="tablist" containers. Keeps Enter/Space
 * browser behaviour intact and adds ArrowLeft / ArrowRight / Home / End.
 */
export function useRovingTabs<T extends string>({
  tabs,
  active,
  onChange,
  idPrefix,
}: {
  tabs: readonly T[]
  active: T
  onChange: (next: T) => void
  idPrefix: string
}) {
  return function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const currentIndex = Math.max(0, tabs.indexOf(active))
    let nextIndex = currentIndex
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    const next = tabs[nextIndex]
    onChange(next)
    document.getElementById(`${idPrefix}-${next}`)?.focus()
  }
}
