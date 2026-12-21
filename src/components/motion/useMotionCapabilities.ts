import { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

export const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)'

function readFinePointer() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(FINE_POINTER_QUERY).matches
}

export function useFinePointer() {
  const [fine, setFine] = useState(readFinePointer)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(FINE_POINTER_QUERY)
    const update = () => setFine(media.matches)
    update()
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])

  return fine
}

/** True only when expressive pointer-driven effects should run. */
export function useMotionCapabilities() {
  const reduce = Boolean(useReducedMotion())
  const finePointer = useFinePointer()
  return {
    reduce,
    finePointer,
    motionOk: !reduce && finePointer,
  }
}
