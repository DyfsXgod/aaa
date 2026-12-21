import i18n from '../i18n'
import { getSupabaseSync } from '../lib/supabase'
import { normalizeRemoteProfile, type RemoteProfile } from '../lib/profileData'
import { getApiBaseUrl } from './client'

export interface RemoteFavorite {
  type: 'team' | 'player' | 'league' | 'match'
  id: string
}

export type { RemoteProfile } from '../lib/profileData'

export class MeApiError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'MeApiError'
    this.status = status
  }
}

export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000

export interface ApiRequestOptions {
  /**
   * Use a token captured when the request was scheduled instead of reading the
   * current session. This prevents a delayed request from being sent as a
   * different account that signed in in the meantime.
   */
  accessToken?: string | null
  signal?: AbortSignal
  timeoutMs?: number
}

export type UpdateProfileOptions = ApiRequestOptions

async function accessToken(): Promise<string | null> {
  const supabase = getSupabaseSync()
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<T> {
  const token =
    'accessToken' in options ? (options.accessToken ?? null) : await accessToken()
  const baseUrl = getApiBaseUrl()
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS
  const controller = new AbortController()
  const externalSignal = options.signal
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const onExternalAbort = () => controller.abort()

  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
  }
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort()
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }

  let response: Response
  try {
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers,
        signal: controller.signal,
      })
    } catch {
      if (timedOut) throw new MeApiError(i18n.t('errors.timeout'))
      if (externalSignal?.aborted || controller.signal.aborted) {
        throw new MeApiError(i18n.t('errors.aborted'))
      }
      throw new MeApiError(i18n.t('errors.network'))
    }

    let parsed: unknown
    try {
      parsed = await response.json()
    } catch {
      if (timedOut) throw new MeApiError(i18n.t('errors.timeout'))
      if (externalSignal?.aborted || controller.signal.aborted) {
        throw new MeApiError(i18n.t('errors.aborted'))
      }
      parsed = null
    }
    const payload =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as { data?: unknown; error?: unknown })
        : null

    if (!response.ok) {
      const errorPayload =
        payload?.error && typeof payload.error === 'object'
          ? (payload.error as { message?: unknown })
          : null
      const message =
        typeof errorPayload?.message === 'string'
          ? errorPayload.message
          : i18n.t('errors.requestFailed', { status: response.status })
      throw new MeApiError(message, response.status)
    }

    if (
      !payload ||
      !Object.prototype.hasOwnProperty.call(payload, 'data') ||
      payload.data === undefined
    ) {
      throw new MeApiError(i18n.t('errors.unexpectedResponse'), response.status)
    }

    return payload.data as T
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort)
  }
}

export async function fetchProfile(
  options: ApiRequestOptions = {},
): Promise<RemoteProfile> {
  const profile = await request<unknown>('/api/me', {}, options)
  return normalizeRemoteProfile(profile)
}

export async function updateProfile(
  update: {
    /** `undefined` leaves the field unchanged; `null` clears it. */
    username?: string | null
    avatarUrl?: string | null
    language?: string
  },
  options: UpdateProfileOptions = {},
): Promise<RemoteProfile> {
  const profile = await request<unknown>(
    '/api/me',
    {
      method: 'PATCH',
      body: JSON.stringify(update),
    },
    options,
  )
  return normalizeRemoteProfile(profile)
}

export function fetchFavorites(options: ApiRequestOptions = {}): Promise<RemoteFavorite[]> {
  return request<RemoteFavorite[]>('/api/me/favorites', {}, options)
}

export function mergeFavorites(
  items: RemoteFavorite[],
  options: ApiRequestOptions = {},
): Promise<RemoteFavorite[]> {
  return request<RemoteFavorite[]>(
    '/api/me/favorites/merge',
    {
      method: 'POST',
      body: JSON.stringify({ items }),
    },
    options,
  )
}

/**
 * Authoritative replace. The server deletes favorites that are absent from the
 * payload, so this is used for "clear all" and device reconciliation.
 */
export function replaceFavorites(
  items: RemoteFavorite[],
  options: ApiRequestOptions = {},
): Promise<RemoteFavorite[]> {
  return request<RemoteFavorite[]>(
    '/api/me/favorites',
    {
      method: 'PUT',
      body: JSON.stringify({ items }),
    },
    options,
  )
}

export function addFavorite(
  type: RemoteFavorite['type'],
  id: string,
  options: ApiRequestOptions = {},
): Promise<RemoteFavorite[]> {
  return request<RemoteFavorite[]>(
    `/api/me/favorites/${type}/${encodeURIComponent(id)}`,
    { method: 'PUT' },
    options,
  )
}

export function removeFavorite(
  type: RemoteFavorite['type'],
  id: string,
  options: ApiRequestOptions = {},
): Promise<RemoteFavorite[]> {
  return request<RemoteFavorite[]>(
    `/api/me/favorites/${type}/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    options,
  )
}
