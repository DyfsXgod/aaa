import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isAuthConfigured, supabase } from '../lib/supabase'
import { languageSyncController } from '../i18n/languageSyncStore'
import { hasNewerSession, signOutWithFallback, type SignOutOutcome } from './signOut'

export interface AuthResult {
  ok: boolean
  /** Translation key (e.g. `auth.errors.wrongCredentials`) resolved by the UI. */
  message: string
  /** True when the action produced a signed-in session (email confirmation disabled). */
  authenticated?: boolean
}

interface AuthContextValue {
  configured: boolean
  loading: boolean
  user: User | null
  session: Session | null
  /** True while the user is following a password-recovery link. */
  recovery: boolean
  signUp: (email: string, password: string) => Promise<AuthResult>
  signIn: (email: string, password: string) => Promise<AuthResult>
  signOut: (expectedUserId?: string) => Promise<SignOutOutcome>
  resetPassword: (email: string) => Promise<AuthResult>
  updatePassword: (password: string) => Promise<AuthResult>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function resultFromError(error: unknown): AuthResult {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (message.includes('invalid login credentials')) return { ok: false, message: 'auth.errors.wrongCredentials' }
  if (message.includes('already registered') || message.includes('already exists')) {
    return { ok: false, message: 'auth.errors.emailInUse' }
  }
  if (message.includes('email not confirmed')) return { ok: false, message: 'auth.errors.emailNotConfirmed' }
  if (message.includes('password should be') || message.includes('weak password')) {
    return { ok: false, message: 'auth.errors.passwordShort' }
  }
  if (message.includes('rate limit') || message.includes('too many requests')) {
    return { ok: false, message: 'auth.rateLimited' }
  }
  return { ok: false, message: 'auth.errors.unexpected' }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isAuthConfigured)
  const [recovery, setRecovery] = useState(false)
  const sessionRef = useRef<Session | null>(null)
  const userRef = useRef<User | null>(null)
  const signOutPromiseRef = useRef<Promise<SignOutOutcome> | null>(null)
  const signInVersionRef = useRef(0)

  const applySession = useCallback((nextSession: Session | null) => {
    sessionRef.current = nextSession
    userRef.current = nextSession?.user ?? null
    setSession(nextSession)
    setUser(nextSession?.user ?? null)
    languageSyncController.setIdentity(nextSession?.user?.id ?? null)
  }, [])

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let active = true
    let authEventVersion = 0
    const eventVersionAtStart = authEventVersion

    // Subscribe before reading the session so auth events (INITIAL_SESSION,
    // SIGNED_IN, PASSWORD_RECOVERY, SIGNED_OUT, ...) are never missed and the
    // initial getSession() result cannot overwrite a newer event.
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      authEventVersion += 1
      if (event === 'SIGNED_IN') signInVersionRef.current += 1
      applySession(nextSession)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
      setLoading(false)
    })

    void (async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (!active || authEventVersion !== eventVersionAtStart) return
        if (error) {
          applySession(null)
        } else {
          applySession(data.session)
        }
      } catch {
        if (!active || authEventVersion !== eventVersionAtStart) return
        applySession(null)
      } finally {
        if (active && authEventVersion === eventVersionAtStart) setLoading(false)
      }
    })()

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [applySession])

  const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, message: 'auth.configuredOff' }
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/login` },
      })
      if (error) return resultFromError(error)
      if (data.session) return { ok: true, message: 'auth.signUp', authenticated: true }
      return { ok: true, message: 'auth.confirmEmail' }
    } catch (error) {
      return resultFromError(error)
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, message: 'auth.configuredOff' }
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) return resultFromError(error)
      return { ok: true, message: 'auth.signIn', authenticated: true }
    } catch (error) {
      return resultFromError(error)
    }
  }, [])

  const signOut = useCallback((expectedUserId?: string): Promise<SignOutOutcome> => {
    const existing = signOutPromiseRef.current
    if (existing) return existing

    if (
      expectedUserId !== undefined &&
      (userRef.current?.id ?? null) !== expectedUserId
    ) {
      // A stale handler from a previous account must not sign out the new one.
      return Promise.resolve({
        serverRevoked: false,
        localCleared: true,
        timedOut: false,
        preservedNewerSession: (userRef.current?.id ?? null) !== null,
      })
    }

    setRecovery(false)
    const initialUserId = userRef.current?.id ?? null
    const signInVersionAtStart = signInVersionRef.current
    const preserveNewerSession = () => {
      const currentSession = sessionRef.current
      if (!currentSession) return false
      if (hasNewerSession(initialUserId, currentSession.user?.id ?? null)) return true
      return signInVersionRef.current !== signInVersionAtStart
    }

    // Invalidate queued language updates before waiting on the network, so a
    // task queued before sign-out cannot be sent while the request is in flight.
    languageSyncController.setIdentity(null)

    const run = (async (): Promise<SignOutOutcome> => {
      try {
        const outcome = await signOutWithFallback(
          supabase,
          () => {
            if (preserveNewerSession()) return
            sessionRef.current = null
            userRef.current = null
            setSession(null)
            setUser(null)
            setLoading(false)
          },
          { preserveNewerSession },
        )
        if (!outcome.localCleared && !outcome.preservedNewerSession) {
          console.error('[auth] local session cleanup failed during sign-out')
        }
        return outcome
      } finally {
        if (preserveNewerSession()) {
          // A different session signed in while the old one was signing out.
          languageSyncController.setIdentity(sessionRef.current?.user?.id ?? null)
        } else {
          sessionRef.current = null
          userRef.current = null
          setSession(null)
          setUser(null)
          setLoading(false)
          languageSyncController.setIdentity(null)
        }
      }
    })().finally(() => {
      signOutPromiseRef.current = null
    })
    signOutPromiseRef.current = run
    return run
  }, [])

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, message: 'auth.configuredOff' }
    const redirectTo = `${window.location.origin}/account/reset`
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
      if (error) return resultFromError(error)
      return { ok: true, message: 'auth.resetSent' }
    } catch (error) {
      return resultFromError(error)
    }
  }, [])

  const updatePassword = useCallback(async (password: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, message: 'auth.configuredOff' }
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) return resultFromError(error)
      setRecovery(false)
      return { ok: true, message: 'auth.passwordUpdated', authenticated: true }
    } catch (error) {
      return resultFromError(error)
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isAuthConfigured,
      loading,
      user,
      session,
      recovery,
      signUp,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
    }),
    [loading, user, session, recovery, signUp, signIn, signOut, resetPassword, updatePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
