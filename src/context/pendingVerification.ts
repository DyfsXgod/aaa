import type {
  MetadataAuthClient,
  MetadataUpdateOutcome,
  SignUpMetadataUpdate,
} from './signUp'

export interface VerifyPendingProfileInput {
  expectedUserId: string
  accessToken: string
  /** Must include active flag, verification request id and user/session refs. */
  isRequestCurrent: () => boolean
  /** Actual active user id, used as an additional guard after async work. */
  getActiveUserId: () => string | null
  fetchProfile: (options: { accessToken: string }) => Promise<{ username: string | null }>
  auth: MetadataAuthClient
  updateMetadata: (
    auth: MetadataAuthClient,
    expectedUserId: string,
    data: SignUpMetadataUpdate,
  ) => Promise<MetadataUpdateOutcome>
  clearPending: (userId: string) => void
}

export type VerifyPendingProfileResult =
  | { status: 'stale' }
  | { status: 'pending' }
  | { status: 'complete'; metadata: MetadataUpdateOutcome }
  | { status: 'error' }

/**
 * Runs the asynchronous pending-signup profile check with identity guards
 * before and after every await. It is extracted so tests exercise the real
 * callback logic used by AuthContext without needing a DOM renderer.
 */
export async function verifyPendingProfile(
  input: VerifyPendingProfileInput,
): Promise<VerifyPendingProfileResult> {
  if (!input.isRequestCurrent()) return { status: 'stale' }

  let profile: { username: string | null }
  try {
    profile = await input.fetchProfile({ accessToken: input.accessToken })
  } catch {
    return input.isRequestCurrent() ? { status: 'error' } : { status: 'stale' }
  }

  if (
    !input.isRequestCurrent() ||
    input.getActiveUserId() !== input.expectedUserId
  ) {
    return { status: 'stale' }
  }

  if (!profile.username) return { status: 'pending' }

  const metadata = await input.updateMetadata(input.auth, input.expectedUserId, {
    username: profile.username,
    username_pending: false,
  })

  if (
    !input.isRequestCurrent() ||
    input.getActiveUserId() !== input.expectedUserId
  ) {
    return { status: 'stale' }
  }
  if (!metadata.ok) {
    if (metadata.reason === 'identity-mismatch') return { status: 'stale' }
    // Keep pending so a later retry can reconcile metadata without re-PATCHing
    // the already saved profile.
    return { status: 'error' }
  }

  input.clearPending(input.expectedUserId)
  return { status: 'complete', metadata }
}
