import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  CalendarDays,
  CheckCircle2,
  Loader2,
  LockKeyhole,
  LogOut,
  Mail,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFavorites } from '../context/FavoritesContext'
import { fetchProfile, updateProfile, MeApiError, type RemoteProfile } from '../api/me'
import { saveProfileForUser, type ProfileSaveOutcome } from '../api/profileSave'
import { USERNAME_MAX_LENGTH, validateUsernameInput } from '../lib/authValidation'
import {
  AVATAR_ACCEPT_VALUE,
  avatarErrorMessageKey,
  avatarValidationErrorMessageKey,
  optimizeAvatarFile,
  uploadAndPersistAvatar,
  validateAvatarFile,
  type AvatarStorageClient,
} from '../lib/avatarUpload'
import { getSupabaseSync, loadSupabase } from '../lib/supabase'
import { fetchProfileWithFreshSession, getFreshAccessTokenForUser } from '../lib/sessionAccess'
import { getAvatarImageSrc, getProfileDisplay } from '../lib/profileData'
import { profileStore } from '../lib/profileStore'
import { useCurrentProfile } from '../lib/useCurrentProfile'
import { emitProfileUpdated } from '../lib/profileUpdates'
import { LANGUAGES, LANGUAGE_STORAGE_KEY, changeLanguageSmooth, persistLanguage, type LanguageCode } from '../i18n'
import { useLanguageSync } from '../i18n/useLanguageSync'
import { FadeIn } from '../components/ui/FadeIn'
import { Logo } from '../components/ui/Logo'
import { Spinner } from '../components/motion/Spinner'

interface AvatarPreview {
  url: string
  blob: Blob
  fileName: string
  width: number
  height: number
  size: number
}

type AvatarStage = 'optimizing' | 'uploading' | 'saving'

export function AccountPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const reduce = useReducedMotion()
  const {
    user,
    session,
    configured,
    loading: authLoading,
    signOut,
    resendVerificationEmail,
    syncUsernameMetadata,
    clearPendingSignUp,
  } = useAuth()
  const { changeLanguage, syncError: languageSyncError, resetSyncError } = useLanguageSync()
  const { teamIds, matchIds, playerIds, leagueIds, favoriteCount, clearAll } = useFavorites()
  const currentProfileState = useCurrentProfile(user?.id ?? null, authLoading)
  const initialProfile =
    user?.id &&
    !authLoading &&
    currentProfileState.status === 'ready' &&
    (!currentProfileState.profile.userId ||
      currentProfileState.profile.userId === user.id)
      ? currentProfileState.profile
      : null
  const [username, setUsername] = useState(initialProfile?.username ?? '')
  const [avatarUrl, setAvatarUrl] = useState(initialProfile?.avatarUrl ?? '')
  const [profileAppliedUserId, setProfileAppliedUserId] = useState<string | null>(
    initialProfile && user ? user.id : null,
  )
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [profileError, setProfileError] = useState<'load' | 'save' | 'session' | 'metadata' | 'inconsistent' | null>(null)
  const [usernameError, setUsernameError] = useState<'invalid' | 'taken' | null>(null)
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<AvatarPreview | null>(null)
  const [avatarStage, setAvatarStage] = useState<AvatarStage | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [avatarImageFailed, setAvatarImageFailed] = useState(false)
  const activeUserIdRef = useRef<string | null>(null)
  const savedUsernameRef = useRef<string | null>(initialProfile?.username ?? null)
  const profileLoadedRef = useRef(Boolean(initialProfile))
  const avatarInputRef = useRef<HTMLInputElement | null>(null)
  const avatarSavePendingRef = useRef(false)
  const mountedRef = useRef(true)
  const signOutPendingRef = useRef(false)
  const lastResetUserIdRef = useRef<string | null>(user?.id ?? null)
  const languageSyncedUserIdRef = useRef<string | null>(null)
  const recoveryAttemptRef = useRef<string | null>(null)
  activeUserIdRef.current = user?.id ?? null
  const profileApplied = Boolean(user?.id) && profileAppliedUserId === user?.id
  const loadingProfile =
    Boolean(user?.id) &&
    !profileApplied &&
    currentProfileState.status !== 'error'

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const applyLoadedProfile = useCallback((profile: RemoteProfile) => {
    const appliedUserId = activeUserIdRef.current
    profileLoadedRef.current = true
    savedUsernameRef.current = profile.username ?? null
    setUsername(profile.username ?? '')
    setAvatarUrl(profile.avatarUrl ?? '')
    setProfileAppliedUserId(appliedUserId)
  }, [])

  const syncProfileLanguage = useCallback(
    (profile: RemoteProfile) => {
      let hasLocalLanguage = false
      try { hasLocalLanguage = Boolean(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)) } catch { /* storage unavailable */ }
      if (!hasLocalLanguage && profile.language && LANGUAGES.some((item) => item.code === profile.language)) {
        void changeLanguageSmooth(i18n, profile.language as LanguageCode).catch((error) => {
          console.error('[i18n] failed to apply profile language', error)
        })
        persistLanguage(profile.language as (typeof LANGUAGES)[number]['code'])
      }
    },
    [i18n],
  )

  useEffect(() => {
    const requestedUserId = user?.id ?? null
    if (lastResetUserIdRef.current === requestedUserId) return
    lastResetUserIdRef.current = requestedUserId
    setSaving(false)
    setSaved(false)
    setProfileError(null)
    setUsernameError(null)
    setResendState('idle')
    setResendMessage(null)
    setAvatarPreview(null)
    setAvatarStage(null)
    setAvatarError(null)
    setAvatarImageFailed(false)
    setUsername('')
    setAvatarUrl('')
    savedUsernameRef.current = null
    profileLoadedRef.current = false
    setProfileAppliedUserId(null)
    languageSyncedUserIdRef.current = null
    recoveryAttemptRef.current = null
  }, [user?.id])

  useEffect(() => {
    if (!user?.id || authLoading) return
    if (currentProfileState.status === 'ready') {
      if (profileAppliedUserId === user.id) return
      applyLoadedProfile(currentProfileState.profile)
      setProfileError((previous) => (previous === 'load' ? null : previous))
      return
    }
    if (currentProfileState.status === 'error' && profileAppliedUserId !== user.id) {
      profileLoadedRef.current = false
      setProfileError((previous) => previous ?? 'load')
    }
  }, [
    user?.id,
    authLoading,
    currentProfileState,
    profileAppliedUserId,
    applyLoadedProfile,
  ])

  useEffect(() => {
    if (!user?.id || authLoading) return
    if (currentProfileState.status !== 'ready') return
    if (languageSyncedUserIdRef.current === user.id) return
    languageSyncedUserIdRef.current = user.id
    syncProfileLanguage(currentProfileState.profile)
  }, [user?.id, authLoading, currentProfileState, syncProfileLanguage])

  // When a valid session appears after an initial profile-load failure, retry
  // the load automatically instead of leaving the avatar save blocked forever.
  useEffect(() => {
    if (!user?.id || authLoading || profileError !== 'load') return
    if (!session?.access_token || session.user?.id !== user.id) return
    const attemptKey = `${user.id}:${session.access_token}`
    if (recoveryAttemptRef.current === attemptKey) return
    recoveryAttemptRef.current = attemptKey
    const expectedUserId = user.id
    let active = true
    void (async () => {
      const loaded = await fetchProfileWithFreshSession(
        getSupabaseSync(),
        expectedUserId,
        (options) => fetchProfile(options),
      )
      if (!active || activeUserIdRef.current !== expectedUserId) return
      if (loaded.ok) {
        profileStore.primeProfile(expectedUserId, loaded.profile)
        applyLoadedProfile(loaded.profile)
        setProfileError(null)
      }
    })()
    return () => { active = false }
  }, [
    profileError,
    user?.id,
    authLoading,
    session?.access_token,
    session?.user?.id,
    applyLoadedProfile,
  ])

  useEffect(() => {
    const previewUrl = avatarPreview?.url
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [avatarPreview?.url])

  useEffect(() => {
    setAvatarImageFailed(false)
  }, [avatarUrl])

  if (authLoading) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="text-muted">{t('account.profileLoading')}</p>
      </div>
    )
  }

  if (!configured) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="font-display text-xl font-bold text-white">{t('auth.configuredOff')}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t('account.notConfigured')}</p>
        <Link to="/" className="mt-4 inline-block font-semibold text-accent">
          {t('notFound.backHome')}
        </Link>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="font-display text-xl font-bold text-white">{t('account.signInTitle')}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t('account.signInText')}</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/login"
            className="rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-accentStrong"
          >
            {t('auth.signIn')}
          </Link>
          <Link
            to="/signup"
            className="rounded-xl border border-white/[0.08] px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-accent/30 hover:text-accent"
          >
            {t('auth.signUp')}
          </Link>
        </div>
      </div>
    )
  }

  if (lastResetUserIdRef.current !== user.id) {
    return (
      <div
        className="mx-auto w-full max-w-2xl py-8"
        role="status"
        aria-label={t('account.profileLoading')}
      >
        <div
          className="skeleton h-8 w-40"
          aria-hidden="true"
        />
        <div
          className="skeleton mt-6 h-40 rounded-2xl"
          aria-hidden="true"
        />
      </div>
    )
  }

  const displayName =
    username.trim() ||
    (profileApplied
      ? ''
      : ((user.user_metadata?.full_name as string | undefined)?.trim() ?? '')) ||
    user.email?.split('@')[0] ||
    t('profile.user')
  const initials = displayName.charAt(0).toUpperCase() || 'U'
  const profileDisplay = getProfileDisplay({
    userId: user.id,
    authLoading: false,
    profileState: currentProfileState,
    metadataName: user.user_metadata?.full_name as string | undefined,
    email: user.email,
    fallbackName: t('profile.user'),
  })
  const headerProfilePending =
    !profileApplied &&
    (profileDisplay.phase === 'loading' || profileDisplay.phase === 'ready')
  const displayedAvatarUrl = getAvatarImageSrc(
    avatarUrl,
    avatarImageFailed,
    avatarPreview?.url,
  )
  const emailConfirmed = Boolean(user.email_confirmed_at)
  const memberSince = user.created_at
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(user.created_at))
    : null

  const visibleProfileError = profileError ?? (languageSyncError ? 'save' : null)

  const handleLanguageChange = (code: LanguageCode) => {
    if (profileError === 'save') setProfileError(null)
    void changeLanguage(code)
  }

  const saveProfile = async (options?: {
    avatarUrlOverride?: string
    accessToken?: string
  }): Promise<boolean> => {
    if (loadingProfile || saving) return false
    const requestUserId = user?.id ?? null
    const isAvatarSave = options?.avatarUrlOverride !== undefined
    if (!requestUserId) {
      setProfileError('session')
      if (isAvatarSave) setAvatarError('account.avatarSessionExpired')
      return false
    }

    let effectiveUsername = username
    let previousUsername = savedUsernameRef.current

    // A failed initial profile load must not permanently block avatar saving.
    // Recover the profile first so username state/previousUsername stay intact.
    if (!profileLoadedRef.current) {
      const loaded = await fetchProfileWithFreshSession(
        getSupabaseSync(),
        requestUserId,
        (options) => fetchProfile(options),
      )
      if (!mountedRef.current || activeUserIdRef.current !== requestUserId) return false
      if (!loaded.ok) {
        if (loaded.reason === 'session') {
          setProfileError('session')
          if (isAvatarSave) setAvatarError('account.avatarSessionExpired')
        } else {
          setProfileError('load')
          if (isAvatarSave) setAvatarError('account.avatarSaveFailed')
        }
        return false
      }
      const typedUsername = username
      applyLoadedProfile(loaded.profile)
      profileStore.primeProfile(requestUserId, loaded.profile)
      setProfileError(null)
      effectiveUsername = typedUsername.trim() ? typedUsername : (loaded.profile.username ?? '')
      if (typedUsername.trim()) setUsername(typedUsername)
      previousUsername = loaded.profile.username ?? null
    }

    const trimmedUsername = effectiveUsername.trim()
    if (trimmedUsername && !validateUsernameInput(trimmedUsername).valid) {
      setUsernameError('invalid')
      if (isAvatarSave) setAvatarError('account.avatarSaveFailed')
      return false
    }

    const requestAccessToken =
      options?.accessToken?.trim() ||
      (await getFreshAccessTokenForUser(getSupabaseSync(), requestUserId))
    if (!mountedRef.current || activeUserIdRef.current !== requestUserId) return false
    if (!requestAccessToken) {
      setProfileError('session')
      if (isAvatarSave) setAvatarError('account.avatarSessionExpired')
      return false
    }

    const avatarUrlForSave =
      options?.avatarUrlOverride !== undefined ? options.avatarUrlOverride : avatarUrl
    setSaving(true)
    setSaved(false)
    setProfileError(null)
    setUsernameError(null)
    resetSyncError()

    let outcome: ProfileSaveOutcome
    try {
      outcome = await saveProfileForUser(
        {
          updateProfile: (payload, options) => updateProfile(payload, options),
        },
        {
          userId: requestUserId,
          accessToken: requestAccessToken,
          payload: {
            username: trimmedUsername || null,
            avatarUrl: avatarUrlForSave.trim() || null,
          },
          previousUsername,
        },
        (ownerId) => mountedRef.current && activeUserIdRef.current === ownerId,
        {
          syncUsernameMetadata: (username, expectedUserId) =>
            syncUsernameMetadata(username, expectedUserId),
        },
      )
    } catch (error) {
      outcome = { status: 'error', error }
    }

    if (!mountedRef.current || activeUserIdRef.current !== requestUserId) return false
    if (outcome.status === 'stale') {
      setSaving(false)
      setProfileError('session')
      if (isAvatarSave) setAvatarError('account.avatarSessionExpired')
      return false
    }
    let applied = false
    if (outcome.status === 'applied') {
      savedUsernameRef.current = outcome.username ?? null
      setUsername(outcome.username ?? '')
      setAvatarUrl(outcome.avatarUrl ?? '')
      setUsernameError(null)
      setSaved(true)
      clearPendingSignUp()
      emitProfileUpdated({
        userId: requestUserId,
        username: outcome.username ?? null,
        avatarUrl: outcome.avatarUrl ?? null,
      })
      applied = true
    } else if (outcome.status === 'metadata-error') {
      if (outcome.applied) {
        savedUsernameRef.current = outcome.applied.username ?? null
        setUsername(outcome.applied.username ?? '')
        setAvatarUrl(outcome.applied.avatarUrl ?? '')
        setUsernameError(null)
        clearPendingSignUp()
        emitProfileUpdated({
          userId: requestUserId,
          username: outcome.applied.username ?? null,
          avatarUrl: outcome.applied.avatarUrl ?? null,
        })
        applied = true
      } else if (isAvatarSave) {
        setAvatarError('account.avatarSaveFailed')
      }
      setSaved(false)
      setProfileError('metadata')
    } else if (outcome.status === 'inconsistent') {
      setSaved(false)
      setProfileError('inconsistent')
      if (isAvatarSave) setAvatarError('account.avatarSaveFailed')
    } else {
      const status = outcome.error instanceof MeApiError ? outcome.error.status : undefined
      const message = outcome.error instanceof Error ? outcome.error.message.toLowerCase() : ''
      if (status === 409) {
        setUsernameError('taken')
      } else if (status === 400 && message.includes('username')) {
        setUsernameError('invalid')
      } else if (status === 401) {
        setProfileError('session')
      } else {
        setProfileError('save')
      }
      if (isAvatarSave) {
        setAvatarError(
          status === 401 ? 'account.avatarSessionExpired' : 'account.avatarSaveFailed',
        )
      }
    }
    setSaving(false)
    return applied
  }

  const handleAvatarFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || avatarStage || saving || loadingProfile) return
    const requestUserId = user?.id ?? null
    if (!requestUserId) return

    setAvatarError(null)
    setAvatarPreview(null)
    const validation = validateAvatarFile(file)
    if (!validation.ok) {
      setAvatarError(avatarValidationErrorMessageKey(validation.reason))
      return
    }

    setAvatarStage('optimizing')
    try {
      const optimized = await optimizeAvatarFile(file)
      if (!mountedRef.current || activeUserIdRef.current !== requestUserId) return
      const url = URL.createObjectURL(optimized.blob)
      setAvatarPreview({
        url,
        blob: optimized.blob,
        fileName: file.name,
        width: optimized.width,
        height: optimized.height,
        size: optimized.blob.size,
      })
    } catch (error) {
      if (mountedRef.current && activeUserIdRef.current === requestUserId) {
        console.error('[avatar] failed to optimize image', error)
        setAvatarError(avatarErrorMessageKey(error))
      }
    } finally {
      if (mountedRef.current && activeUserIdRef.current === requestUserId) {
        setAvatarStage(null)
      }
    }
  }

  const handleCancelAvatarPreview = () => {
    if (avatarStage) return
    setAvatarPreview(null)
    setAvatarError(null)
    if (avatarInputRef.current) avatarInputRef.current.value = ''
  }

  const handleSaveAvatar = async () => {
    if (
      avatarSavePendingRef.current ||
      !avatarPreview ||
      avatarStage ||
      saving ||
      loadingProfile
    ) {
      return
    }
    const requestUserId = user?.id ?? null
    const authClient = getSupabaseSync() ?? (await loadSupabase())
    if (!requestUserId || !authClient) {
      setAvatarError('account.avatarSessionExpired')
      return
    }
    avatarSavePendingRef.current = true
    const preview = avatarPreview
    setAvatarError(null)
    setAvatarStage('uploading')
    try {
      const result = await uploadAndPersistAvatar({
        client: authClient as unknown as AvatarStorageClient,
        userId: requestUserId,
        blob: preview.blob,
        isCurrentUser: () =>
          mountedRef.current && activeUserIdRef.current === requestUserId,
        onStage: (stage) => {
          if (mountedRef.current && activeUserIdRef.current === requestUserId) {
            setAvatarStage(stage)
          }
        },
        saveProfile: (publicUrl, accessToken) =>
          saveProfile({ avatarUrlOverride: publicUrl, accessToken }),
      })
      if (!mountedRef.current || activeUserIdRef.current !== requestUserId) return
      if (result.ok) {
        setAvatarPreview(null)
        setAvatarError(null)
        if (avatarInputRef.current) avatarInputRef.current.value = ''
      } else {
        console.error('[avatar] upload or profile save failed', result.error)
        const errorKey = avatarErrorMessageKey(result.error)
        setAvatarError((current) => current ?? errorKey)
      }
    } catch (error) {
      if (mountedRef.current && activeUserIdRef.current === requestUserId) {
        console.error('[avatar] upload failed', error)
        const errorKey = avatarErrorMessageKey(error)
        setAvatarError((current) => current ?? errorKey)
      }
    } finally {
      avatarSavePendingRef.current = false
      if (mountedRef.current && activeUserIdRef.current === requestUserId) {
        setAvatarStage(null)
      }
    }
  }

  const handleResendVerification = async () => {
    if (resendState === 'sending' || emailConfirmed) return
    setResendState('sending')
    setResendMessage(null)
    try {
      const result = await resendVerificationEmail()
      if (result.ok) {
        setResendState('sent')
        setResendMessage(result.message)
      } else {
        setResendState('error')
        setResendMessage(result.message)
      }
    } catch (error) {
      console.error('[auth] resend verification failed', error)
      setResendState('error')
      setResendMessage('auth.errors.resendFailed')
    }
  }

  const handleSignOut = async () => {
    if (signOutPendingRef.current) return
    signOutPendingRef.current = true
    const startUserId = activeUserIdRef.current
    let shouldNavigate = false
    try {
      const outcome = await signOut(startUserId ?? undefined)
      shouldNavigate = !outcome.preservedNewerSession
    } catch (error) {
      console.error('[auth] sign out failed', error)
      shouldNavigate = true
    } finally {
      signOutPendingRef.current = false
      if (!mountedRef.current || !shouldNavigate) return
      const currentUserId = activeUserIdRef.current
      if (currentUserId === null || currentUserId === startUserId) navigate('/')
    }
  }

  return (
    <div>
      <FadeIn>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Logo compact imgClassName="h-11" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">{t('account.title')}</p>
              <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {t('account.profile')}
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex items-center gap-2 rounded-xl border border-white/[0.08] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-danger/30 hover:text-danger active:scale-[0.98]"
          >
            <LogOut className="h-4 w-4" />
            {t('auth.signOut')}
          </button>
        </div>
      </FadeIn>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <FadeIn delay={0.04}>
        <section className="rounded-2xl border border-white/[0.07] bg-panel p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold text-white">{t('account.settings')}</h2>

          <div className="mt-5 flex items-center gap-4">
            {headerProfilePending ? (
              <>
                <span
                  className="skeleton h-14 w-14 shrink-0 rounded-full"
                  aria-hidden="true"
                />
                <div
                  className="min-w-0 flex-1"
                  role="status"
                  aria-label={t('account.profileLoading')}
                >
                  <span
                    className="skeleton block h-4 w-28 max-w-full"
                    aria-hidden="true"
                  />
                  <span
                    className="skeleton mt-2 block h-3 w-40 max-w-full"
                    aria-hidden="true"
                  />
                  <span className="sr-only">{t('account.profileLoading')}</span>
                </div>
              </>
            ) : (
              <>
                {displayedAvatarUrl ? (
                  <img
                    key={displayedAvatarUrl}
                    src={displayedAvatarUrl}
                    alt={avatarPreview ? t('account.avatarPreview') : t('account.avatar')}
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white/10"
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (avatarPreview) {
                        setAvatarPreview(null)
                        setAvatarError('account.avatarDecodeFailed')
                      } else {
                        setAvatarImageFailed(true)
                      }
                    }}
                  />
                ) : (
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e0f7e8] to-[#8fd9ae] font-display text-lg font-extrabold text-[#0a1a10] ring-2 ring-white/10">
                    {initials}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{displayName}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-muted">
                    <Mail className="h-3 w-3 shrink-0" />
                    {user.email}
                  </p>
                  {memberSince && (
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                      <CalendarDays className="h-3 w-3 shrink-0" />
                      {t('account.memberSince')} {memberSince}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          <label className="mt-5 block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('auth.email')}
            </span>
            <input
              value={user.email ?? ''}
              disabled
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm text-slate-400"
            />
          </label>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('account.username')}
            </span>
            <input
              value={username}
              onChange={(event) => {
                setUsername(event.target.value)
                if (usernameError) setUsernameError(null)
              }}
              placeholder={t('account.username')}
              maxLength={USERNAME_MAX_LENGTH}
              disabled={loadingProfile}
              aria-invalid={usernameError !== null}
              className={`w-full rounded-xl border bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-accent/40 disabled:opacity-60 ${usernameError ? 'border-danger/40' : 'border-white/[0.08]'}`}
            />
            {usernameError && (
              <span role="alert" className="mt-1.5 block text-[11px] text-danger">
                {usernameError === 'taken' ? t('account.usernameTaken') : t('account.usernameInvalid')}
              </span>
            )}
          </label>

          <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {t('account.avatarUpload')}
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-muted">
                  {t('account.avatarUploadHint')}
                </p>
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept={AVATAR_ACCEPT_VALUE}
                className="sr-only"
                aria-label={t('account.avatarChooseFile')}
                onChange={(event) => void handleAvatarFileChange(event)}
                disabled={loadingProfile || Boolean(avatarStage) || saving}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={loadingProfile || Boolean(avatarStage) || saving}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {t('account.avatarChooseFile')}
              </button>
            </div>

            {avatarStage && (
              <p role="status" className="mt-3 flex items-center gap-2 text-[11px] text-accent">
                <Spinner className="h-3.5 w-3.5" />
                {t(
                  avatarStage === 'optimizing'
                    ? 'account.avatarOptimizing'
                    : avatarStage === 'uploading'
                      ? 'account.avatarUploading'
                      : 'account.avatarSaving',
                )}
              </p>
            )}

            {avatarPreview && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-accent/15 bg-accent/[0.05] p-3">
                <img
                  src={avatarPreview.url}
                  alt={t('account.avatarPreview')}
                  width={64}
                  height={64}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-white/10"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-200">{avatarPreview.fileName}</p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {t('account.avatarOptimizedDetails', {
                      size: Math.max(1, Math.round(avatarPreview.size / 1024)),
                      width: avatarPreview.width,
                      height: avatarPreview.height,
                    })}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveAvatar()}
                      disabled={Boolean(avatarStage) || saving}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[11px] font-bold text-ink transition hover:bg-accentStrong disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {avatarStage === 'uploading' || avatarStage === 'saving' ? (
                        <Spinner className="h-3.5 w-3.5" />
                      ) : null}
                      {t('account.avatarSave')}
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelAvatarPreview}
                      disabled={Boolean(avatarStage)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 transition hover:border-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t('account.avatarCancel')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {avatarError && (
              <p role="alert" className="mt-3 text-xs leading-relaxed text-danger">
                {t(avatarError)}
              </p>
            )}
          </div>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('account.language')}
            </span>
            <select
              value={i18n.language}
              onChange={(event) => handleLanguageChange(event.target.value as LanguageCode)}
              className="w-full rounded-xl border border-white/[0.08] bg-panel px-4 py-3 text-sm text-white outline-none transition focus:border-accent/40"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => void saveProfile()}
            disabled={
              saving ||
              loadingProfile ||
              profileError === 'load' ||
              Boolean(avatarPreview) ||
              Boolean(avatarStage)
            }
            className="mt-5 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-ink transition hover:bg-accentStrong disabled:opacity-60"
          >
            {saved ? t('account.saved') : t('account.saveChanges')}
          </button>
          <AnimatePresence initial={false}>
            {visibleProfileError && (
              <motion.p
                key={visibleProfileError}
                role="alert"
                initial={reduce ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: reduce ? 0 : 0.18 }}
                className="mt-3 text-xs text-danger"
              >
                {visibleProfileError === 'load'
                  ? t('account.loadFailed')
                  : visibleProfileError === 'session'
                    ? t('auth.sessionExpired')
                    : visibleProfileError === 'metadata'
                      ? t('account.metadataSyncFailed')
                      : visibleProfileError === 'inconsistent'
                        ? t('account.profileSyncInconsistent')
                        : t('account.saveFailed')}
              </motion.p>
            )}
          </AnimatePresence>
        </section>
        </FadeIn>

        <FadeIn delay={0.08}>
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard icon={Users} label={t('account.savedClubs')} value={teamIds.length} />
            <StatCard icon={Star} label={t('account.savedMatches')} value={matchIds.length} />
            <StatCard icon={Trophy} label={t('nav.players')} value={playerIds.length + leagueIds.length} />
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-white">{t('nav.favorites')}</h2>
              {favoriteCount > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-danger/20 bg-danger/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-danger transition hover:bg-danger/10 active:scale-[0.98]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('account.clearFavorites')}
                </button>
              )}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t('account.syncedHint')}</p>
            <Link
              to="/favorites"
              className="mt-4 inline-block rounded-xl border border-white/[0.08] px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-accent/30 hover:text-accent"
            >
              {t('favorites.title')}
            </Link>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-panel p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white">{t('account.security')}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">{t('account.securityHint')}</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/15 bg-accent/10 text-accent">
                <ShieldCheck className="h-4 w-4" />
              </span>
            </div>

            <div className="mt-5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                {t('account.emailStatus')}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 truncate text-[12px] font-medium text-slate-200">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                  {user.email}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${
                    emailConfirmed
                      ? 'border-accent/20 bg-accent/10 text-accent'
                      : 'border-amber/20 bg-amber/10 text-amber'
                  }`}
                >
                  {emailConfirmed ? <CheckCircle2 className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                  {emailConfirmed ? t('account.emailConfirmed') : t('account.emailNotConfirmed')}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {!emailConfirmed && (
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  disabled={resendState === 'sending'}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent disabled:cursor-not-allowed disabled:opacity-60 active:scale-[0.98]"
                >
                  {resendState === 'sending' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {resendState === 'sending' ? t('auth.sending') : t('account.resendEmail')}
                </button>
              )}
              <Link
                to="/account/reset"
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-accent/30 hover:text-accent active:scale-[0.98]"
              >
                <LockKeyhole className="h-3.5 w-3.5" />
                {t('account.changePassword')}
              </Link>
            </div>

            <AnimatePresence initial={false}>
              {resendMessage && (
                <motion.p
                  key={resendMessage}
                  role={resendState === 'error' ? 'alert' : 'status'}
                  initial={reduce ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: reduce ? 0 : 0.18 }}
                  className={`mt-3 text-xs ${resendState === 'error' ? 'text-danger' : 'text-accent'}`}
                >
                  {t(resendMessage)}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </section>
        </FadeIn>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value }: { icon: typeof Star; label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-panel p-5">
      <Icon className="h-5 w-5 text-accent" />
      <p className="mt-4 font-display text-3xl font-extrabold text-white">{value}</p>
      <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
    </div>
  )
}
