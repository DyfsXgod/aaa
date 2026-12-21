import type { SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

/**
 * Synchronous configuration flag: safe to read without loading the Supabase
 * client bundle. The client itself is created lazily on first auth need.
 */
export const isAuthConfigured = Boolean(url && anonKey)

let client: SupabaseClient | null = null
let pendingClient: Promise<SupabaseClient | null> | null = null

export function getSupabaseSync(): SupabaseClient | null {
  return client
}

/**
 * Loads @supabase/supabase-js lazily and creates the singleton client once.
 * A failed load clears the in-flight promise so a user-initiated retry works.
 */
export function loadSupabase(): Promise<SupabaseClient | null> {
  if (!isAuthConfigured || !url || !anonKey) return Promise.resolve(null)
  if (client) return Promise.resolve(client)
  if (!pendingClient) {
    pendingClient = import('@supabase/supabase-js')
      .then(({ createClient }) => {
        if (!client) {
          client = createClient(url, anonKey, { auth: { persistSession: true } })
        }
        return client
      })
      .catch((error: unknown) => {
        pendingClient = null
        throw error
      })
  }
  return pendingClient
}

function hasStoredAuthSession(): boolean {
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key && /^sb-.*-auth-token(\.\d+)?$/.test(key)) return true
    }
  } catch {
    // Storage unavailable: nothing to restore eagerly.
  }
  return false
}

function hasPendingSignUp(): boolean {
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key && key.startsWith('footly.signup.pending.v1')) return true
    }
  } catch {
    // Storage unavailable.
  }
  return false
}

function hasAuthCallbackInUrl(): boolean {
  if (typeof window === 'undefined') return false
  const hash = window.location.hash
  const search = window.location.search
  return (
    /(?:^|[#&])(?:access_token|refresh_token|type=recovery)=/.test(hash) ||
    /[?&](?:code|token_hash)=/.test(search) ||
    /[?&]type=recovery/.test(search)
  )
}

/**
 * Guests on regular pages should not download or initialize Supabase at all.
 * Eager loading is limited to auth/account routes, OAuth/recovery callbacks,
 * an existing persisted session, or a pending signup that needs verification.
 */
export function shouldEagerLoadAuth(): boolean {
  if (!isAuthConfigured || typeof window === 'undefined') return false
  const pathname = window.location.pathname
  if (
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/account' ||
    pathname.startsWith('/account/')
  ) {
    return true
  }
  if (hasAuthCallbackInUrl()) return true
  return hasStoredAuthSession() || hasPendingSignUp()
}
