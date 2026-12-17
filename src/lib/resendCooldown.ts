export interface ResendCooldownState {
  email: string
  seconds: number
}

export function normalizeResendEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function startResendCooldown(
  email: string,
  seconds: number,
): ResendCooldownState | null {
  const normalized = normalizeResendEmail(email)
  if (!normalized || seconds <= 0) return null
  return { email: normalized, seconds }
}

export function remainingResendCooldown(
  state: ResendCooldownState | null,
  email: string,
): number {
  if (!state) return 0
  if (state.email !== normalizeResendEmail(email)) return 0
  return Math.max(0, state.seconds)
}

export function tickResendCooldown(
  state: ResendCooldownState | null,
): ResendCooldownState | null {
  if (!state) return null
  if (state.seconds <= 1) return null
  return { ...state, seconds: state.seconds - 1 }
}
