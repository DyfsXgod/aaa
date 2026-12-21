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
import type { Session, SupabaseClient, User } from '@supabase/supabase-js'
import {
  getSupabaseSync,
  isAuthConfigured,
  loadSupabase,
  shouldEagerLoadAuth,
} from '../lib/supabase'
import { fetchProfile, updateProfile } from '../api/me'
import { languageSyncController } from '../i18n/languageSyncStore'
import { hasNewerSession, signOutWithFallback, type SignOutOutcome } from './signOut'
import {
  SignUpCoordinator,
  checkActiveSessionForUser,
  isPendingSignUpStorageKey,
  pendingSignUpForActiveUser,
  resolvePendingSignUpForSession,
  syncPendingUsernameOnSignIn,
  updateUsernameMetadata,
  type MetadataUpdateOutcome,
  type PendingSignUp,
} from './signUp'
import { verifyPendingProfile } from './pendingVerification'
import { createResilientPendingStorage } from '../lib/pendingStorage'
import { mapAuthError as resultFromError } from './authErrors'

export interface AuthResult {
  ok: boolean
  /** Translation key (e.g. `auth.errors.wrongCredentials`) resolved by the UI. */
  message: string
  /** True when the action produced a signed-in session (email confirmation disabled). */
  authenticated?: boolean
  /** True when the Supabase user exists but the profile PATCH must be retried. */
  profilePending?: boolean
  /** True when the pending account no longer has an active session. */
  sessionExpired?: boolean
}

interface AuthContextValue {
  configured: boolean
  loading: boolean
  user: User | null
  session: Session | null
  /** True while the user is following a password-recovery link. */
  recovery: boolean
  signUp: (email: string, password: string, username: string) => Promise<AuthResult>
  completePendingSignUp: (username: string) => Promise<AuthResult>
  signIn: (email: string, password: string) => Promise<AuthResult>
  signOut: (expectedUserId?: string) => Promise<SignOutOutcome>
  resetPassword: (email: string) => Promise<AuthResult>
  updatePassword: (password: string) => Promise<AuthResult>
  resendVerificationEmail: (email?: string) => Promise<AuthResult>
  syncUsernameMetadata: (
    username: string | null,
    expectedUserId: string,
  ) => Promise<boolean>
  /** A signup whose username/profile PATCH is still waiting to be completed. */
  pendingSignUp: PendingSignUp | null
  /** True while the persisted/metadata pending signup is being verified. */
  pendingSignUpChecking: boolean
  /** True only after the current session/profile check confirmed username is missing. */
  pendingSignUpVerified: boolean
  /** Re-run pending signup profile verification after a failed check. */
  retryPendingSignUpCheck: () => void
  /** Clear pending signup state after profile save or explicit resolution. */
  clearPendingSignUp: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function createSignUpCoordinator(): SignUpCoordinator {
  const resilient = createResilientPendingStorage(
    () => (typeof window !== 'undefined' ? window.localStorage : null),
    () => (typeof window !== 'undefined' ? window.sessionStorage : null),
  )
  return new SignUpCoordinator(resilient.storage)
}

async function syncUsernameMetadataWithClient(
  client: SupabaseClient | null,
  expectedUserId: string,
  username: string | null,
): Promise<MetadataUpdateOutcome> {
  if (!client || !expectedUserId) {
    return { ok: false, reason: 'unavailable' }
  }
  return updateUsernameMetadata(
    {
      getSession: () => client.auth.getSession(),
      updateUser: (input) => client.auth.updateUser(input),
    },
    expectedUserId,
    { username: username ?? null, username_pending: false },
  )
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(() => isAuthConfigured && shouldEagerLoadAuth())
  const [recovery, setRecovery] = useState(false)
  const sessionRef = useRef<Session | null>(null)
  const userRef = useRef<User | null>(null)
  const signOutPromiseRef = useRef<Promise<SignOutOutcome> | null>(null)
  const signInVersionRef = useRef(0)
  const signUpCoordinatorRef = useRef<SignUpCoordinator | null>(null)
  if (signUpCoordinatorRef.current === null) {
    signUpCoordinatorRef.current = createSignUpCoordinator()
  }
  const initialPersistedPending = signUpCoordinatorRef.current?.pendingSignUp ?? null
  const [pendingSignUp, setPendingSignUp] = useState<PendingSignUp | null>(
    initialPersistedPending,
  )
  const [pendingSignUpChecking, setPendingSignUpChecking] = useState(
    Boolean(initialPersistedPending),
  )
  const [pendingSignUpVerified, setPendingSignUpVerified] = useState(false)
  const [pendingCheckVersion, setPendingCheckVersion] = useState(0)
  const verificationRequestRef = useRef(0)
  const mountedRef = useRef(true)
  const attachedClientRef = useRef<SupabaseClient | null>(null)
  const cleanupAuthRef = useRef<(() => void) | null>(null)

  const applyPendingCoordinatorState = useCallback(
    (activeUserId: string | null) => {
      const coordinator = signUpCoordinatorRef.current
      const pending = pendingSignUpForActiveUser(
        coordinator?.pendingSignUp ?? null,
        activeUserId,
      )
      if (!pending && coordinator?.pendingSignUp) {
        coordinator.syncActiveUser(activeUserId)
      }
      setPendingSignUp(pending)
      setPendingSignUpChecking(Boolean(pending))
      setPendingSignUpVerified(false)
      setPendingCheckVersion((version) => version + 1)
    },
    [],
  )

  const applySession = useCallback(
    (nextSession: Session | null) => {
      verificationRequestRef.current += 1
      sessionRef.current = nextSession
      userRef.current = nextSession?.user ?? null
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      const userId = nextSession?.user?.id ?? null
      const coordinator = signUpCoordinatorRef.current
      // Align memory with this tab's active identity so only that user's
      // per-user pending key is loaded/migrated, then reload that owner's latest
      // record written by another tab.
      coordinator?.syncActiveUser(userId)
      if (userId) coordinator?.reloadFromStorage(userId)

      if (nextSession?.user) {
        const storedPending = coordinator?.pendingSignUp ?? null
        const resolved = resolvePendingSignUpForSession(
          storedPending,
          nextSession.user,
        )
        if (resolved && !storedPending) {
          // Restore after tab close/localStorage loss using only non-secret
          // metadata, then let the profile verification effect confirm it.
          coordinator?.restorePending(resolved)
        }
      }

      applyPendingCoordinatorState(userId)
      languageSyncController.setIdentity(userId)
    },
    [applyPendingCoordinatorState],
  )

  const attachClient = useCallback(
    (client: SupabaseClient | null) => {
      if (!client || attachedClientRef.current === client) return
      attachedClientRef.current = client
      cleanupAuthRef.current?.()
      let active = true
      let authEventVersion = 0

      // Subscribe before reading the session so auth events (INITIAL_SESSION,
      // SIGNED_IN, PASSWORD_RECOVERY, SIGNED_OUT, ...) are never missed and the
      // initial getSession() result cannot overwrite a newer event.
      const { data: subscription } = client.auth.onAuthStateChange((event, nextSession) => {
        if (!active || !mountedRef.current) return
        authEventVersion += 1
        if (event === 'SIGNED_IN') signInVersionRef.current += 1
        applySession(nextSession)
        if (event === 'PASSWORD_RECOVERY') setRecovery(true)
        if (event === 'SIGNED_OUT') setRecovery(false)
        setLoading(false)
      })
      cleanupAuthRef.current = () => {
        active = false
        subscription.subscription.unsubscribe()
      }

      void (async () => {
        try {
          const { data, error } = await client.auth.getSession()
          if (!active || !mountedRef.current || authEventVersion !== 0) return
          if (!error) {
            applySession(data.session)
          }
          // On a session lookup error keep current state and pending storage
          // untouched; auth events or the next check can recover.
        } catch {
          // Transient lookup failure is not a sign-out and must not clear pending.
        } finally {
          if (active && mountedRef.current && authEventVersion === 0) setLoading(false)
        }
      })()
    },
    [applySession],
  )

  const ensureAuthClient = useCallback(async (): Promise<SupabaseClient | null> => {
    if (!isAuthConfigured) return null
    try {
      const client = await loadSupabase()
      if (client) attachClient(client)
      return client
    } catch {
      return null
    }
  }, [attachClient])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cleanupAuthRef.current?.()
      cleanupAuthRef.current = null
      attachedClientRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!isAuthConfigured) {
      setLoading(false)
      return
    }
    if (!shouldEagerLoadAuth()) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    void ensureAuthClient().then((client) => {
      if (!active) return
      if (!client) setLoading(false)
    })
    return () => {
      active = false
    }
  }, [ensureAuthClient])

  // Re-sync pending signup state across tabs (including close/new-tab localStorage
  // writes, completion in another tab, logout and A -> B switches).
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onStorage = (event: StorageEvent) => {
      if (!isPendingSignUpStorageKey(event.key)) return
      const coordinator = signUpCoordinatorRef.current
      if (!coordinator) return
      verificationRequestRef.current += 1
      const activeUserId = userRef.current?.id ?? null
      const reloaded = coordinator.reloadFromStorage(activeUserId)
      if (!reloaded) {
        setPendingSignUp(null)
        setPendingSignUpChecking(false)
        setPendingSignUpVerified(false)
        return
      }
      const eligible = pendingSignUpForActiveUser(reloaded, activeUserId)
      if (!eligible) {
        // No active session or a different user owns this tab's session: never
        // adopt another user's pending record and clear stale data.
        coordinator.syncActiveUser(activeUserId)
        setPendingSignUp(null)
        setPendingSignUpChecking(false)
        setPendingSignUpVerified(false)
        return
      }
      setPendingSignUp(eligible)
      setPendingSignUpChecking(true)
      setPendingSignUpVerified(false)
      setPendingCheckVersion((version) => version + 1)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Verify persisted/metadata-recovered pending signup against the active
  // Supabase session and profile. Every async boundary checks a request id and
  // the live user/session refs, and metadata writes additionally verify the
  // actual Supabase session inside updateUsernameMetadata.
  useEffect(() => {
    const authClient = getSupabaseSync()
    if (loading || !authClient) return
    const coordinator = signUpCoordinatorRef.current
    const pending = coordinator?.pendingSignUp ?? null
    if (!pending) {
      verificationRequestRef.current += 1
      setPendingSignUp(null)
      setPendingSignUpChecking(false)
      setPendingSignUpVerified(false)
      return
    }

    const activeUserId = user?.id ?? null
    const eligible = pendingSignUpForActiveUser(pending, activeUserId)
    if (!eligible || !session || user?.id !== eligible.userId) {
      verificationRequestRef.current += 1
      coordinator?.syncActiveUser(activeUserId)
      setPendingSignUp(
        pendingSignUpForActiveUser(
          coordinator?.pendingSignUp ?? null,
          activeUserId,
        ),
      )
      setPendingSignUpChecking(false)
      setPendingSignUpVerified(false)
      return
    }

    let active = true
    const requestId = verificationRequestRef.current + 1
    verificationRequestRef.current = requestId
    const expectedUserId = eligible.userId
    const accessToken = session.access_token
    setPendingSignUpChecking(true)
    setPendingSignUpVerified(false)

    const isRequestCurrent = () =>
      active &&
      requestId === verificationRequestRef.current &&
      userRef.current?.id === expectedUserId &&
      sessionRef.current?.user?.id === expectedUserId

    const authForMetadata = {
      getSession: () => authClient.auth.getSession(),
      updateUser: (input: { data: { username?: string | null; username_pending?: boolean } }) =>
        authClient.auth.updateUser(input),
    }

    void verifyPendingProfile({
      expectedUserId,
      accessToken,
      isRequestCurrent,
      getActiveUserId: () => sessionRef.current?.user?.id ?? null,
      fetchProfile: (options) => fetchProfile(options),
      auth: authForMetadata,
      updateMetadata: updateUsernameMetadata,
      clearPending: (userId) => coordinator?.clearPending(userId),
    }).then((result) => {
      if (result.status === 'stale' || !isRequestCurrent()) return
      if (result.status === 'complete') {
        setPendingSignUp(null)
        setPendingSignUpChecking(false)
        setPendingSignUpVerified(false)
        return
      }
      const current = pendingSignUpForActiveUser(
        coordinator?.pendingSignUp ?? null,
        userRef.current?.id ?? null,
      )
      setPendingSignUp(current)
      setPendingSignUpChecking(false)
      setPendingSignUpVerified(result.status === 'pending')
    })

    return () => {
      active = false
      verificationRequestRef.current += 1
    }
  }, [
    loading,
    user?.id,
    session?.access_token,
    pendingSignUp?.userId,
    pendingSignUp?.email,
    pendingSignUp?.username,
    pendingCheckVersion,
  ])

  const signUp = useCallback(async (email: string, password: string, username: string): Promise<AuthResult> => {
    const authClient = await ensureAuthClient()
    if (!authClient) return { ok: false, message: 'auth.configuredOff' }
    verificationRequestRef.current += 1
    const result = await signUpCoordinatorRef.current!.signUp({
      email,
      password,
      username,
      redirectTo: `${window.location.origin}/login`,
      auth: authClient.auth,
      profiles: {
        fetchProfile: (options) => fetchProfile(options),
        updateProfile: (payload, options) => updateProfile(payload, options),
      },
      mapAuthError: resultFromError,
    })
    if (result.sessionExpired) {
      applySession(null)
      return result
    }
    const coordinator = signUpCoordinatorRef.current
    const pending = pendingSignUpForActiveUser(
      coordinator?.pendingSignUp ?? null,
      userRef.current?.id ?? null,
    )
    setPendingSignUp(pending)
    setPendingSignUpChecking(Boolean(pending))
    setPendingSignUpVerified(false)
    if (pending) setPendingCheckVersion((version) => version + 1)
    return result
  }, [applySession, ensureAuthClient])

  const completePendingSignUp = useCallback(async (username: string): Promise<AuthResult> => {
    const authClient = await ensureAuthClient()
    if (!authClient) return { ok: false, message: 'auth.configuredOff' }
    verificationRequestRef.current += 1
    const result = await signUpCoordinatorRef.current!.completePendingSignUp({
      username,
      auth: authClient.auth,
      profiles: {
        fetchProfile: (options) => fetchProfile(options),
        updateProfile: (payload, options) => updateProfile(payload, options),
      },
    })
    if (result.sessionExpired) {
      applySession(null)
      return result
    }
    const coordinator = signUpCoordinatorRef.current
    const pending = pendingSignUpForActiveUser(
      coordinator?.pendingSignUp ?? null,
      userRef.current?.id ?? null,
    )
    setPendingSignUp(pending)
    if (pending) {
      setPendingSignUpChecking(true)
      setPendingSignUpVerified(false)
      setPendingCheckVersion((version) => version + 1)
    } else {
      setPendingSignUpChecking(false)
      setPendingSignUpVerified(false)
    }
    return result
  }, [applySession, ensureAuthClient])

  const retryPendingSignUpCheck = useCallback(() => {
    verificationRequestRef.current += 1
    setPendingCheckVersion((version) => version + 1)
  }, [])

  const clearPendingSignUp = useCallback(() => {
    verificationRequestRef.current += 1
    const activeUserId = userRef.current?.id ?? null
    if (activeUserId) signUpCoordinatorRef.current?.clearPending(activeUserId)
    const coordinator = signUpCoordinatorRef.current
    setPendingSignUp(
      pendingSignUpForActiveUser(coordinator?.pendingSignUp ?? null, activeUserId),
    )
    setPendingSignUpChecking(false)
    setPendingSignUpVerified(false)
  }, [])

  const syncUsernameMetadata = useCallback(
    async (username: string | null, expectedUserId: string): Promise<boolean> => {
      const client = getSupabaseSync() ?? (await ensureAuthClient())
      const outcome = await syncUsernameMetadataWithClient(
        client,
        expectedUserId,
        username,
      )
      return outcome.ok
    },
    [ensureAuthClient],
  )

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const authClient = await ensureAuthClient()
    if (!authClient) return { ok: false, message: 'auth.configuredOff' }
    try {
      const { data, error } = await authClient.auth.signInWithPassword({ email, password })
      if (error) return resultFromError(error)

      if (data.session) {
        const expectedUserId = data.session.user.id
        try {
          const profile = await fetchProfile({ accessToken: data.session.access_token })
          const sync = await syncPendingUsernameOnSignIn({
            metadata: data.user?.user_metadata,
            profileUsername: profile.username,
            accessToken: data.session.access_token,
            expectedUserId,
            auth: {
              getSession: () => authClient.auth.getSession(),
              updateUser: (input) => authClient.auth.updateUser(input),
            },
            updateProfile: (payload, options) => updateProfile(payload, options),
          })
          if (!sync.ok) {
            if (sync.message === 'auth.errors.identityMismatch') {
              return { ok: false, message: sync.message }
            }
            const active = await checkActiveSessionForUser(authClient.auth, expectedUserId)
            if (active !== 'ok') {
              return {
                ok: false,
                message:
                  active === 'identity-mismatch'
                    ? 'auth.errors.identityMismatch'
                    : 'auth.errors.profileSaveFailed',
              }
            }
            const pending = await signUpCoordinatorRef.current!.rememberPendingProfile({
              userId: expectedUserId,
              email: data.session.user.email ?? email,
              username: sync.pendingUsername ?? '',
              password,
              verifyActiveSession: (ownerId) =>
                checkActiveSessionForUser(authClient.auth, ownerId),
            })
            if (!pending) {
              // Identity changed during fingerprinting; storage was not touched.
              const after = await checkActiveSessionForUser(
                authClient.auth,
                expectedUserId,
              )
              return {
                ok: false,
                message:
                  after === 'identity-mismatch'
                    ? 'auth.errors.identityMismatch'
                    : 'auth.errors.profileSaveFailed',
              }
            }
            if (
              sessionRef.current?.user?.id === expectedUserId &&
              userRef.current?.id === expectedUserId
            ) {
              setPendingSignUp(pending)
              setPendingSignUpChecking(true)
              setPendingSignUpVerified(false)
              setPendingCheckVersion((version) => version + 1)
            }
            return {
              ok: false,
              message: sync.message ?? 'auth.errors.profileSaveFailed',
              profilePending: true,
            }
          }
          if (sync.profileComplete) {
            const active = await checkActiveSessionForUser(authClient.auth, expectedUserId)
            if (active !== 'ok') {
              return {
                ok: false,
                message:
                  active === 'identity-mismatch'
                    ? 'auth.errors.identityMismatch'
                    : 'auth.errors.profileSaveFailed',
              }
            }
            // The profile now has a username (existing or synced from metadata),
            // so clear any pending record restored while the session refreshed.
            const coordinator = signUpCoordinatorRef.current
            coordinator?.clearPending(expectedUserId)
            if (
              sessionRef.current?.user?.id === expectedUserId &&
              userRef.current?.id === expectedUserId
            ) {
              setPendingSignUp(
                pendingSignUpForActiveUser(
                  coordinator?.pendingSignUp ?? null,
                  expectedUserId,
                ),
              )
              setPendingSignUpChecking(false)
              setPendingSignUpVerified(false)
            }
          }
        } catch {
          // Sign-in itself succeeded; the user can set/update username in account settings.
        }
      }

      return { ok: true, message: 'auth.signIn', authenticated: true }
    } catch (error) {
      return resultFromError(error)
    }
  }, [ensureAuthClient])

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

    const initialUserId = userRef.current?.id ?? null
    setRecovery(false)
    verificationRequestRef.current += 1
    // Remove only pending data owned by the account signing out; never delete
    // another user's persistent pending record from a shared browser.
    signUpCoordinatorRef.current?.resetForUser(initialUserId)
    setPendingSignUp(null)
    setPendingSignUpChecking(false)
    setPendingSignUpVerified(false)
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
        const client = getSupabaseSync() ?? (await ensureAuthClient())
        const outcome = await signOutWithFallback(
          client,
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
  }, [ensureAuthClient])

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    const authClient = await ensureAuthClient()
    if (!authClient) return { ok: false, message: 'auth.configuredOff' }
    const redirectTo = `${window.location.origin}/account/reset`
    try {
      const { error } = await authClient.auth.resetPasswordForEmail(email, { redirectTo })
      if (error) return resultFromError(error)
      return { ok: true, message: 'auth.resetSent' }
    } catch (error) {
      return resultFromError(error)
    }
  }, [ensureAuthClient])

  const updatePassword = useCallback(async (password: string): Promise<AuthResult> => {
    const authClient = await ensureAuthClient()
    if (!authClient) return { ok: false, message: 'auth.configuredOff' }
    try {
      const { data: sessionData, error: sessionError } = await authClient.auth.getSession()
      if (sessionError) return resultFromError(sessionError)
      const expectedUserId = sessionData.session?.user?.id ?? null
      if (!expectedUserId) return { ok: false, message: 'auth.sessionExpired' }
      const preCheck = await checkActiveSessionForUser(authClient.auth, expectedUserId)
      if (preCheck === 'identity-mismatch') {
        return { ok: false, message: 'auth.errors.identityMismatch' }
      }
      if (preCheck === 'unavailable') {
        return { ok: false, message: 'auth.errors.unexpected' }
      }
      const { error } = await authClient.auth.updateUser({ password })
      if (error) return resultFromError(error)
      const postCheck = await checkActiveSessionForUser(authClient.auth, expectedUserId)
      if (postCheck !== 'ok') {
        return {
          ok: false,
          message:
            postCheck === 'identity-mismatch'
              ? 'auth.errors.identityMismatch'
              : 'auth.errors.unexpected',
        }
      }
      setRecovery(false)
      return { ok: true, message: 'auth.passwordUpdated', authenticated: true }
    } catch (error) {
      return resultFromError(error)
    }
  }, [ensureAuthClient])

  const resendVerificationEmail = useCallback(async (emailOverride?: string): Promise<AuthResult> => {
    const authClient = await ensureAuthClient()
    if (!authClient) return { ok: false, message: 'auth.configuredOff' }
    const email = (emailOverride ?? userRef.current?.email ?? '').trim()
    if (!email) return { ok: false, message: 'auth.errors.resendFailed' }
    try {
      const { error } = await authClient.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: `${window.location.origin}/login` },
      })
      if (error) {
        const mapped = resultFromError(error)
        return {
          ok: false,
          message:
            mapped.message === 'auth.errors.unexpected'
              ? 'auth.errors.resendFailed'
              : mapped.message,
        }
      }
      return { ok: true, message: 'auth.verificationSent' }
    } catch (error) {
      const mapped = resultFromError(error)
      return {
        ok: false,
        message:
          mapped.message === 'auth.errors.unexpected'
            ? 'auth.errors.resendFailed'
            : mapped.message,
      }
    }
  }, [ensureAuthClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isAuthConfigured,
      loading,
      user,
      session,
      recovery,
      signUp,
      completePendingSignUp,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      resendVerificationEmail,
      syncUsernameMetadata,
      pendingSignUp,
      pendingSignUpChecking,
      pendingSignUpVerified,
      retryPendingSignUpCheck,
      clearPendingSignUp,
    }),
    [
      loading,
      user,
      session,
      recovery,
      signUp,
      completePendingSignUp,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      resendVerificationEmail,
      syncUsernameMetadata,
      pendingSignUp,
      pendingSignUpChecking,
      pendingSignUpVerified,
      retryPendingSignUpCheck,
      clearPendingSignUp,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
