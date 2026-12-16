import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarDays, LogOut, Mail, Star, Trash2, Trophy, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFavorites } from '../context/FavoritesContext'
import { fetchProfile, updateProfile } from '../api/me'
import { saveProfileForUser, type ProfileSaveOutcome } from '../api/profileSave'
import { LANGUAGES, LANGUAGE_STORAGE_KEY, persistLanguage, type LanguageCode } from '../i18n'
import { useLanguageSync } from '../i18n/useLanguageSync'

export function AccountPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user, session, configured, loading: authLoading, signOut } = useAuth()
  const { changeLanguage, syncError: languageSyncError, resetSyncError } = useLanguageSync()
  const { teamIds, matchIds, playerIds, leagueIds, favoriteCount, clearAll } = useFavorites()
  const [username, setUsername] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [profileError, setProfileError] = useState<'load' | 'save' | null>(null)
  const activeUserIdRef = useRef<string | null>(null)
  const mountedRef = useRef(true)
  const signOutPendingRef = useRef(false)
  activeUserIdRef.current = user?.id ?? null

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    let active = true
    const requestedUserId = user?.id ?? null
    setSaving(false)
    setSaved(false)
    setProfileError(null)
    setUsername('')
    setAvatarUrl('')
    if (!requestedUserId) {
      setLoadingProfile(false)
      return () => { active = false }
    }
    setLoadingProfile(true)
    const requestSession =
      session && session.user?.id === requestedUserId ? session : null
    const fetchOptions = requestSession?.access_token
      ? { accessToken: requestSession.access_token }
      : undefined
    void fetchProfile(fetchOptions)
      .then((profile) => {
        if (!active || activeUserIdRef.current !== requestedUserId) return
        setUsername(profile.username ?? '')
        setAvatarUrl(profile.avatarUrl ?? '')
        let hasLocalLanguage = false
        try { hasLocalLanguage = Boolean(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)) } catch { /* storage unavailable */ }
        if (!hasLocalLanguage && profile.language && LANGUAGES.some((item) => item.code === profile.language)) {
          void i18n.changeLanguage(profile.language).catch((error) => {
            console.error('[i18n] failed to apply profile language', error)
          })
          persistLanguage(profile.language as (typeof LANGUAGES)[number]['code'])
        }
      })
      .catch(() => {
        if (active && activeUserIdRef.current === requestedUserId) setProfileError('load')
      })
      .finally(() => {
        if (active && activeUserIdRef.current === requestedUserId) setLoadingProfile(false)
      })
    return () => { active = false }
  }, [user?.id])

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

  const displayName = username.trim() || (user.user_metadata?.full_name as string | undefined) || user.email?.split('@')[0] || ''
  const initials = displayName.charAt(0).toUpperCase() || 'U'
  const avatarIsUrl = /^https?:\/\//i.test(avatarUrl.trim())
  const memberSince = user.created_at
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(user.created_at))
    : null

  const visibleProfileError = profileError ?? (languageSyncError ? 'save' : null)

  const handleLanguageChange = (code: LanguageCode) => {
    if (profileError === 'save') setProfileError(null)
    void changeLanguage(code)
  }

  const saveProfile = async () => {
    if (profileError === 'load' || loadingProfile || saving) return
    const requestUserId = user?.id ?? null
    if (
      !requestUserId ||
      !session ||
      session.user?.id !== requestUserId ||
      !session.access_token
    ) {
      if (mountedRef.current && activeUserIdRef.current === requestUserId) {
        setProfileError('save')
      }
      return
    }
    const requestAccessToken = session.access_token
    setSaving(true)
    setSaved(false)
    setProfileError(null)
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
            username: username.trim() || null,
            avatarUrl: avatarUrl.trim() || null,
          },
        },
        (ownerId) => mountedRef.current && activeUserIdRef.current === ownerId,
      )
    } catch (error) {
      outcome = { status: 'error', error }
    }

    if (!mountedRef.current || activeUserIdRef.current !== requestUserId) return
    if (outcome.status === 'stale') return
    if (outcome.status === 'applied') {
      setUsername(outcome.username ?? '')
      setAvatarUrl(outcome.avatarUrl ?? '')
      setSaved(true)
    } else {
      setProfileError('save')
    }
    setSaving(false)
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
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">{t('account.title')}</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {t('account.profile')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex items-center gap-2 rounded-xl border border-white/[0.08] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-danger/30 hover:text-danger"
        >
          <LogOut className="h-4 w-4" />
          {t('auth.signOut')}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <section className="rounded-2xl border border-white/[0.07] bg-panel p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold text-white">{t('account.settings')}</h2>

          <div className="mt-5 flex items-center gap-4">
            {avatarIsUrl ? (
              <img
                src={avatarUrl}
                alt={t('account.avatar')}
                className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white/10"
                referrerPolicy="no-referrer"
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
              onChange={(event) => setUsername(event.target.value)}
              placeholder={t('account.username')}
              maxLength={60}
              disabled={loadingProfile}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-accent/40 disabled:opacity-60"
            />
          </label>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('account.avatarUrl')}
            </span>
            <input
              type="url"
              value={avatarUrl}
              onChange={(event) => setAvatarUrl(event.target.value)}
              placeholder={t('account.avatarUrlPlaceholder')}
              maxLength={2048}
              disabled={loadingProfile}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-accent/40 disabled:opacity-60"
            />
            <span className="mt-1.5 block text-[10px] leading-relaxed text-muted">{t('account.avatarUrlHint')}</span>
          </label>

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
            disabled={saving || loadingProfile || profileError === 'load'}
            className="mt-5 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-ink transition hover:bg-accentStrong disabled:opacity-60"
          >
            {saved ? t('account.saved') : t('account.saveChanges')}
          </button>
          {visibleProfileError && (
            <p role="alert" className="mt-3 text-xs text-danger">
              {visibleProfileError === 'load' ? t('account.loadFailed') : t('account.saveFailed')}
            </p>
          )}
        </section>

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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-danger/20 bg-danger/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-danger transition hover:bg-danger/10"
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
        </section>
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
