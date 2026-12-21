import { AnimatedNumber, type AnimatedNumberProps } from './AnimatedNumber'

export type CountUpProps = Omit<AnimatedNumberProps, 'value'> & {
  value: number | null | undefined
}

/**
 * Backwards-compatible alias for the Stage 1 name. New work should import
 * `AnimatedNumber` directly.
 */
export function CountUp(props: CountUpProps) {
  return <AnimatedNumber {...props} />
}
