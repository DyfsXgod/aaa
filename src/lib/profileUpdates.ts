export interface ProfileUpdateDetail {
  userId: string
  username: string | null
  avatarUrl: string | null
}

const PROFILE_UPDATED_EVENT = 'footly:profile-updated'

export function emitProfileUpdated(detail: ProfileUpdateDetail): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ProfileUpdateDetail>(PROFILE_UPDATED_EVENT, { detail }))
}

export function subscribeToProfileUpdates(
  handler: (detail: ProfileUpdateDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<ProfileUpdateDetail>).detail
    if (detail && typeof detail.userId === 'string') handler(detail)
  }
  window.addEventListener(PROFILE_UPDATED_EVENT, listener)
  return () => window.removeEventListener(PROFILE_UPDATED_EVENT, listener)
}
