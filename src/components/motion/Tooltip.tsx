import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { easeOut } from '../../lib/motion'

/**
 * Portal-rendered tooltip so it is never clipped by card/table overflow.
 * Opens on hover (fine pointers only, after a short delay) and on keyboard
 * focus; closes on leave, blur, pointer down or Escape-like focus loss.
 */
export function Tooltip({
  label,
  children,
  side = 'top',
  delay = 260,
}: {
  label: string
  children: ReactNode
  side?: 'top' | 'bottom'
  delay?: number
}) {
  const reduce = useReducedMotion()
  const id = useId()
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null)
  const timerRef = useRef<number | null>(null)
  const triggerRef = useRef<HTMLSpanElement>(null)

  const canShow = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const show = (immediate = false) => {
    if (!canShow()) return
    clearTimer()
    const open = () => {
      const element = triggerRef.current
      if (!element) return
      const rect = element.getBoundingClientRect()
      setCoords({
        x: rect.left + rect.width / 2,
        y: side === 'bottom' ? rect.bottom + 8 : rect.top - 8,
      })
    }
    if (immediate) open()
    else timerRef.current = window.setTimeout(open, delay)
  }

  const hide = () => {
    clearTimer()
    setCoords(null)
  }

  useEffect(() => () => clearTimer(), [])

  return (
    <>
      <span
        ref={triggerRef}
        className="inline-flex"
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') show()
        }}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onPointerDown={hide}
        onFocus={() => show(true)}
        onBlur={hide}
      >
        {children}
      </span>
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {coords && (
              <span
                aria-hidden="true"
                className="pointer-events-none fixed z-[95]"
                style={{
                  left: coords.x,
                  top: coords.y,
                  transform: `translate(-50%, ${side === 'bottom' ? '0' : '-100%'})`,
                }}
              >
                <motion.span
                  id={id}
                  role="tooltip"
                  className="tooltip-surface block"
                  initial={reduce ? false : { opacity: 0, y: side === 'bottom' ? -4 : 4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: side === 'bottom' ? -3 : 3, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: easeOut }}
                >
                  {label}
                </motion.span>
              </span>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
