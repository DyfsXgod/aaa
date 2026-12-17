export interface AuthRedirectState {
  user: { id: string } | null
  busy: boolean
  profilePending: boolean
  recovery: boolean
  mode: 'signin' | 'signup' | 'reset'
}

/**
 * Only redirect an already-authenticated visitor when no auth action is in
 * progress and no signup profile save is waiting for a retry. Without this,
 * Supabase's SIGNED_IN event during signup can navigate to /account before the
 * profile PATCH finishes and swallow username/network errors.
 */
export function shouldRedirectToAccount({
  user,
  busy,
  profilePending,
  recovery,
  mode,
}: AuthRedirectState): boolean {
  if (!user || busy || profilePending || recovery || mode === 'reset') return false
  return true
}
