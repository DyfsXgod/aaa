import { useEffect, useRef, useState } from 'react'
import { animate, useInView, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { clamp, easeOut, motionDuration } from '../../lib/motion'
import { cn } from '../../lib/utils'

export interface AnimatedNumberProps {
  /** Real value to display. `null` / `undefined` / `NaN` render the fallback. */
  value: number | null | undefined
  decimals?: number
  /** 600–1200 ms is recommended; shorter values are clamped unless 0 is passed. */
  duration?: number
  delay?: number
  from?: number
  prefix?: string
  suffix?: string
  fallback?: string
  className?: string
  locale?: string
  /** Custom formatter; receives the intermediate value and fixed decimals. */
  format?: (value: number, decimals: number) => string
  ariaLabel?: string
}

function normalizeDecimals(decimals: number) {
  if (!Number.isFinite(decimals)) return 0
  return clamp(Math.round(decimals), 0, 4)
}

/**
 * Reusable animated statistic.
 * - Counts from `from` (0 by default) to the real value once the block enters view.
 * - Subsequent value changes tween from the currently displayed value.
 * - Never overshoots the final value (tween + explicit clamp).
 * - Shows `—` for missing values instead of inventing data.
 * - Honours prefers-reduced-motion and never restarts on unrelated rerenders.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  duration = motionDuration.count,
  delay = 0,
  from = 0,
  prefix = '',
  suffix = '',
  fallback = '—',
  className,
  locale,
  format,
  ariaLabel,
}: AnimatedNumberProps) {
  const { i18n } = useTranslation()
  const ref = useRef<HTMLSpanElement>(null)
  const reduce = Boolean(useReducedMotion())
  const inView = useInView(ref, { once: true, margin: '-16px' })
  const hasValue = typeof value === 'number' && Number.isFinite(value)
  const target = hasValue ? (value as number) : null
  const places = normalizeDecimals(decimals)
  const activeLocale = locale ?? i18n.language
  const [display, setDisplay] = useState<number | null>(() => (hasValue ? (reduce ? target : from) : null))
  const displayRef = useRef(display)
  const hasAnimatedRef = useRef(false)
  const previousTargetRef = useRef<number | null>(null)
  displayRef.current = display

  const formatValue = (input: number) => {
    if (format) return format(input, places)
    return new Intl.NumberFormat(activeLocale, {
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    }).format(input)
  }

  useEffect(() => {
    if (target === null) {
      hasAnimatedRef.current = false
      previousTargetRef.current = null
      setDisplay(null)
      return
    }

    if (reduce) {
      hasAnimatedRef.current = true
      previousTargetRef.current = target
      setDisplay(target)
      return
    }

    if (!inView) return

    const firstRun = !hasAnimatedRef.current
    const startRaw = firstRun
      ? from
      : (displayRef.current ?? previousTargetRef.current ?? from)
    const low = Math.min(startRaw, target)
    const high = Math.max(startRaw, target)
    const start = clamp(startRaw, low, high)
    previousTargetRef.current = target
    hasAnimatedRef.current = true

    if (Math.abs(start - target) < 1e-9) {
      setDisplay(target)
      return
    }

    const effectiveDuration = duration <= 0 ? 0 : clamp(duration, 0.6, 1.2)
    if (effectiveDuration === 0) {
      setDisplay(target)
      return
    }

    const controls = animate(start, target, {
      duration: effectiveDuration,
      delay: firstRun ? delay : 0,
      ease: easeOut,
      onUpdate: (latest) => {
        setDisplay(clamp(latest, low, high))
      },
      onComplete: () => {
        setDisplay(target)
      },
    })
    return () => controls.stop()
  }, [delay, duration, from, inView, reduce, target])

  if (!hasValue || target === null) {
    return (
      <span ref={ref} className={cn('tabular inline-block', className)} aria-label={ariaLabel}>
        {fallback}
      </span>
    )
  }

  const rendered = display === null ? from : display

  return (
    <span
      ref={ref}
      className={cn('tabular inline-block', className)}
      aria-label={ariaLabel ?? `${prefix}${formatValue(target)}${suffix}`}
    >
      {prefix}
      {formatValue(rendered)}
      {suffix}
    </span>
  )
}
