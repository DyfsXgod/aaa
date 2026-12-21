import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import type { Match } from '../../types'
import { motionSpring } from '../../lib/motion'
import { cn, formatDate } from '../../lib/utils'

export interface MatchDateEntry {
  label: string
  dayMatches: Match[]
  dateKey: string | null
}

export function MatchDateStrip({
  entries,
  selectedDate,
  todayKey,
  onSelect,
}: {
  entries: MatchDateEntry[]
  selectedDate: string
  todayKey: string
  onSelect: (label: string) => void
}) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const scrollRef = useRef<HTMLDivElement>(null)
  const activeButtonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const container = scrollRef.current
    const button = activeButtonRef.current
    if (!container || !button) return
    const containerRect = container.getBoundingClientRect()
    const buttonRect = button.getBoundingClientRect()
    const centeredOffset =
      buttonRect.left -
      containerRect.left -
      (containerRect.width - buttonRect.width) / 2
    if (Math.abs(centeredOffset) < 2) return
    container.scrollTo({
      left: Math.max(0, container.scrollLeft + centeredOffset),
      behavior: reduce ? 'auto' : 'smooth',
    })
  }, [reduce, selectedDate])

  if (entries.length === 0) return null

  return (
    <div className="card min-w-0 max-w-full p-2">
      <div
        ref={scrollRef}
        role="group"
        aria-label={t('matches.selectDate')}
        className="match-date-scrollbar flex min-w-0 max-w-full snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain scroll-smooth px-0.5 py-0.5"
      >
        {entries.map(({ label, dayMatches, dateKey }) => {
          const active = selectedDate === label
          const isToday = dateKey !== null && dateKey === todayKey
          const liveCount = dayMatches.filter(
            (match) => match.status === 'live' || match.status === 'halftime',
          ).length
          const kickoff = dayMatches[0]?.kickoff ?? label
          const weekday = formatDate(kickoff, { weekday: 'short' })
          const day = formatDate(kickoff, { day: 'numeric' })
          const month = formatDate(kickoff, { month: 'short' })

          return (
            <button
              key={label}
              ref={active ? activeButtonRef : undefined}
              type="button"
              onClick={() => onSelect(label)}
              aria-pressed={active}
              aria-current={isToday ? 'date' : undefined}
              title={
                isToday
                  ? `${label} · ${t('common.today')}`
                  : label
              }
              className={cn(
                'group relative flex h-[104px] w-[86px] shrink-0 snap-start flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border px-2 text-center transition-colors duration-200 sm:w-[96px] lg:w-[108px]',
                active
                  ? 'border-transparent'
                  : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]',
                isToday && !active && 'ring-1 ring-accent/20',
              )}
            >
              {active && (
                <motion.span
                  layoutId="match-date-active"
                  aria-hidden="true"
                  className="border-orbit absolute inset-0 rounded-2xl border border-accent/30 bg-accent/[0.09] shadow-[0_0_28px_-14px_rgba(0,255,102,0.7)]"
                  transition={reduce ? { duration: 0 } : motionSpring.indicator}
                />
              )}

              {isToday && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_9px_rgba(0,255,102,0.9)]"
                />
              )}

              <span
                className={cn(
                  'relative flex max-w-full items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-[0.12em] transition-colors duration-200',
                  active ? 'text-accent' : 'text-muted',
                )}
              >
                <span className="max-w-full truncate whitespace-nowrap">{weekday}</span>
              </span>

              <span
                className={cn(
                  'tabular relative font-display text-[22px] font-extrabold leading-none tracking-tight transition-colors duration-200',
                  active ? 'text-white' : 'text-slate-200 group-hover:text-white',
                )}
              >
                {day}
              </span>

              <span className="relative max-w-full truncate whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
                {month}
              </span>

              <span
                className={cn(
                  'relative flex max-w-full items-center justify-center gap-1 text-[9px] font-semibold leading-none transition-colors duration-200',
                  active ? 'text-accent' : 'text-muted',
                )}
              >
                <span className="max-w-full truncate whitespace-nowrap">
                  {t('matches.fixtures', { count: dayMatches.length })}
                </span>
                {liveCount > 0 && (
                  <span className="flex shrink-0 items-center gap-1 font-bold text-accent">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                    {liveCount}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
