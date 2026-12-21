import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion'
import { forwardRef, type ReactNode } from 'react'
import { useNavigationType } from 'react-router-dom'
import { easeOut, pageTransition } from '../../lib/motion'

interface PageLayerProps {
  children: ReactNode
  reduce: boolean
  isPop: boolean
}

/**
 * Keyed page layer. With AnimatePresence `popLayout`, the old page is taken
 * out of layout flow immediately and fades out while the new page enters, so
 * navigation never waits for the exit animation. Exiting layers ignore pointer
 * events so they cannot steal clicks during the crossfade.
 */
const PageLayer = forwardRef<HTMLDivElement, PageLayerProps>(function PageLayer(
  { children, reduce, isPop },
  ref,
) {
  const isPresent = useIsPresent()
  const initial = isPop
    ? { opacity: 0, y: 8, scale: 0.998 }
    : pageTransition.initial

  return (
    <motion.div
      ref={ref}
      className="page-motion min-w-0"
      initial={reduce ? false : initial}
      animate={reduce ? undefined : pageTransition.animate}
      exit={reduce ? { opacity: 1 } : pageTransition.exit}
      style={{ pointerEvents: isPresent ? undefined : 'none' }}
      aria-hidden={isPresent ? undefined : true}
    >
      {children}
    </motion.div>
  )
})

/**
 * Advanced route transition + a thin neon beam that sweeps once across the
 * top edge on each pathname change. Keyed on pathname only, so query-string
 * tab switches do not replay the page transition. Browser back/forward (POP)
 * gets a slightly shorter vertical entrance.
 */
export function PageTransition({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  const navigationType = useNavigationType()
  const isPop = navigationType === 'POP'

  return (
    <>
      {!reduce && (
        <motion.span
          key={routeKey}
          aria-hidden="true"
          className="route-beam"
          initial={{ scaleX: 0, opacity: 0.9 }}
          animate={{ scaleX: 1, opacity: 0 }}
          transition={{ duration: 0.55, ease: easeOut }}
        />
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        <PageLayer key={routeKey} reduce={Boolean(reduce)} isPop={isPop}>
          {children}
        </PageLayer>
      </AnimatePresence>
    </>
  )
}
