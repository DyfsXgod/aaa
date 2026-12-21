/**
 * Fixed ambient atmosphere for the app shell. All glows are pure radial
 * gradients (no blur filters) and only three slow, low-opacity loops run at
 * once. CSS disables them entirely under prefers-reduced-motion.
 */
export function AmbientBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="premium-grid absolute -inset-x-10 -top-10 bottom-0 opacity-50" />
      <span className="ambient-orb ambient-orb--green ambient-orb--drift-a -right-48 -top-40 h-[680px] w-[680px]" />
      <span className="ambient-orb ambient-orb--cyan ambient-orb--drift-b -left-56 top-[32%] h-[600px] w-[600px]" />
      <span className="ambient-orb ambient-orb--teal ambient-orb--breathe bottom-[-12%] right-[16%] h-[440px] w-[440px]" />
    </div>
  )
}
