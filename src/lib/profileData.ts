import type { ProfileSnapshot } from './profileStore'

export interface RemoteProfile {
  userId: string
  username: string | null
  avatarUrl: string | null
  language: string | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function readOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed || null
}

/**
 * Normalizes the /api/me profile payload. The backend profile row uses
 * snake_case (`user_id`, `avatar_url`), while the frontend contract is
 * camelCase (`userId`, `avatarUrl`). Supporting both shapes keeps profile
 * avatar updates compatible across backend/frontend deployments. Auth metadata
 * is never consulted: the authenticated profile is the source of truth.
 */
export function normalizeRemoteProfile(raw: unknown): RemoteProfile {
  const record = asRecord(raw)
  if (!record) {
    return { userId: '', username: null, avatarUrl: null, language: null }
  }

  const userId =
    readOptionalString(record.userId) ?? readOptionalString(record.user_id) ?? ''
  const username = readOptionalString(record.username)
  const avatarUrl =
    readOptionalString(record.avatarUrl) ?? readOptionalString(record.avatar_url)
  const language = readOptionalString(record.language)

  return { userId, username, avatarUrl, language }
}

/**
 * Returns the image source to render for an authenticated avatar. The local
 * preview takes precedence while present; otherwise the saved profile URL is
 * used unless it previously failed to load (in which case the UI shows the
 * initials fallback).
 */
export function getAvatarImageSrc(
  avatarUrl: string | null | undefined,
  imageFailed: boolean,
  previewUrl?: string | null,
): string | null {
  const preview = typeof previewUrl === 'string' ? previewUrl.trim() : ''
  if (preview) return preview
  if (imageFailed) return null

  const url = typeof avatarUrl === 'string' ? avatarUrl.trim() : ''
  return /^https?:\/\//i.test(url) ? url : null
}

export type ProfileDisplayPhase =
  | 'auth-loading'
  | 'guest'
  | 'loading'
  | 'ready'
  | 'error'

export interface ProfileDisplayInput {
  userId: string | null | undefined
  authLoading: boolean
  profileState: ProfileSnapshot
  metadataName?: string | null
  email?: string | null
  fallbackName?: string | null
}

export interface ProfileDisplay {
  phase: ProfileDisplayPhase
  showSkeleton: boolean
  displayName: string
  avatarUrl: string | null
  email: string | null
}

function emailPrefix(email: string | null | undefined): string {
  const value = typeof email === 'string' ? email.trim() : ''
  if (!value) return ''
  const at = value.indexOf('@')
  return (at >= 0 ? value.slice(0, at) : value).trim()
}

function getFallbackProfileName(input: ProfileDisplayInput): string {
  const metadataName =
    typeof input.metadataName === 'string' ? input.metadataName.trim() : ''
  const fallbackName =
    typeof input.fallbackName === 'string' ? input.fallbackName.trim() : ''
  return metadataName || emailPrefix(input.email) || fallbackName
}

/**
 * Derives the user identity surface state for an authenticated account.
 * While Supabase Auth or GET /api/me is resolving, neither email nor Auth
 * metadata nor a default initials avatar is exposed. The profile is the source
 * of truth once available; fallbacks are only used after an API error.
 */
export function getProfileDisplay(input: ProfileDisplayInput): ProfileDisplay {
  if (input.authLoading) {
    return {
      phase: 'auth-loading',
      showSkeleton: true,
      displayName: '',
      avatarUrl: null,
      email: null,
    }
  }

  const userId = typeof input.userId === 'string' ? input.userId.trim() : ''
  if (!userId) {
    return {
      phase: 'guest',
      showSkeleton: false,
      displayName: '',
      avatarUrl: null,
      email: null,
    }
  }

  const state = input.profileState
  if (
    state.status === 'ready' &&
    (!state.profile.userId || state.profile.userId === userId)
  ) {
    const username =
      typeof state.profile.username === 'string'
        ? state.profile.username.trim()
        : ''
    const fallbackName =
      typeof input.fallbackName === 'string' ? input.fallbackName.trim() : ''
    return {
      phase: 'ready',
      showSkeleton: false,
      displayName: username || emailPrefix(input.email) || fallbackName,
      avatarUrl: state.profile.avatarUrl,
      email: input.email ?? null,
    }
  }

  if (state.status === 'error') {
    return {
      phase: 'error',
      showSkeleton: false,
      displayName: getFallbackProfileName(input),
      avatarUrl: null,
      email: input.email ?? null,
    }
  }

  // Loading, idle, or a stale profile belonging to another account: wait
  // neutrally instead of showing the wrong user's data.
  return {
    phase: 'loading',
    showSkeleton: true,
    displayName: '',
    avatarUrl: null,
    email: null,
  }
}

export type AvatarPresentationKind = 'skeleton' | 'image' | 'initials' | 'none'

export interface AvatarPresentation {
  kind: AvatarPresentationKind
  src: string | null
}

export function getAvatarPresentation(
  display: ProfileDisplay,
  imageFailed: boolean,
  previewUrl?: string | null,
): AvatarPresentation {
  if (display.phase === 'auth-loading' || display.phase === 'loading') {
    return { kind: 'skeleton', src: null }
  }
  if (display.phase === 'guest') {
    return { kind: 'none', src: null }
  }
  const src = getAvatarImageSrc(display.avatarUrl, imageFailed, previewUrl)
  return src ? { kind: 'image', src } : { kind: 'initials', src: null }
}
