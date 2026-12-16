import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Logo } from '../components/ui/Logo'
import { LanguageSwitcher } from '../components/layout/LanguageSwitcher'

type AuthMode = 'signin' | 'signup' | 'reset'

export function AuthPage({ mode }: { mode: AuthMode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { signIn, signUp, resetPassword, updatePassword, configured, loading, user, recovery } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const recoveryMode = mode === 'reset' && recovery

  // A confirmed email link (or an already signed-in visitor) lands on /login.
  useEffect(() => {
    if (user && !recovery && mode !== 'reset') navigate('/account', { replace: true })
  }, [user, recovery, mode, navigate])

  if (!configured) {
    return (
      <AuthShell>
        <Logo />
        <p className="mt-6 text-center text-sm text-muted">{t('auth.configuredOff')}</p>
        <Link to="/" className="mt-4 inline-flex justify-center text-sm font-semibold text-accent">
          {t('notFound.backHome')}
        </Link>
      </AuthShell>
    )
  }

  if (loading) {
    return (
      <AuthShell>
        <Logo />
        <Loader2 className="mt-8 h-5 w-5 animate-spin text-accent" />
      </AuthShell>
    )
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setMessage(null)

    if (recoveryMode) {
      if (password.length < 8) {
        setError('auth.errors.passwordShort')
        return
      }
      if (password !== confirm) {
        setError('auth.errors.passwordMismatch')
        return
      }
    } else {
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        setError('auth.errors.invalidEmail')
        return
      }
      if (mode !== 'reset') {
        if (password.length < 8) {
          setError('auth.errors.passwordShort')
          return
        }
        if (mode === 'signup' && password !== confirm) {
          setError('auth.errors.passwordMismatch')
          return
        }
      }
    }

    setBusy(true)
    try {
      if (recoveryMode) {
        const result = await updatePassword(password)
        if (!result.ok) setError(result.message)
        else navigate('/account', { replace: true })
        return
      }

      const result =
        mode === 'signin'
          ? await signIn(email, password)
          : mode === 'signup'
            ? await signUp(email, password)
            : await resetPassword(email)

      if (!result.ok) {
        setError(result.message)
      } else if (result.authenticated) {
        navigate('/account')
      } else {
        setMessage(result.message)
      }
    } finally {
      setBusy(false)
    }
  }

  const title = recoveryMode
    ? t('auth.recoveryTitle')
    : mode === 'signin'
      ? t('auth.signInCta')
      : mode === 'signup'
        ? t('auth.signUpCta')
        : t('auth.resetTitle')

  const submitLabel = recoveryMode
    ? t('auth.updatePassword')
    : mode === 'reset'
      ? t('auth.sendLink')
      : title

  return (
    <AuthShell>
      <Logo />
      <h1 className="mt-6 text-center font-display text-2xl font-extrabold text-white">{title}</h1>

      {mode === 'reset' && (
        <p className="mt-2 text-center text-sm text-muted">
          {recoveryMode ? t('auth.recoveryText') : t('auth.resetText')}
        </p>
      )}

      <form onSubmit={submit} className="mt-6 space-y-4">
        {!recoveryMode && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('auth.email')}
            </span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-accent/40"
              autoComplete="email"
              required
            />
          </label>
        )}

        {(recoveryMode || mode !== 'reset') && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {recoveryMode ? t('auth.newPassword') : t('auth.password')}
            </span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-accent/40"
              autoComplete={mode === 'signin' && !recoveryMode ? 'current-password' : 'new-password'}
              required
            />
          </label>
        )}

        {(recoveryMode || mode === 'signup') && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('auth.confirmPassword')}
            </span>
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-accent/40"
              autoComplete="new-password"
              required
            />
          </label>
        )}

        {error && <p className="rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-xs text-danger">{t(error)}</p>}
        {message && <p className="rounded-lg border border-accent/20 bg-accent/10 px-3 py-2 text-xs text-accent">{t(message)}</p>}

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-bold text-ink transition hover:bg-accentStrong disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </button>
      </form>

      <div className="mt-5 flex items-center justify-between text-xs">
        {mode === 'signin' ? (
          <>
            <Link to="/account/reset" className="font-semibold text-muted transition hover:text-accent">
              {t('auth.forgot')}
            </Link>
            <Link to="/signup" className="font-semibold text-accent">
              {t('auth.noAccount')}
            </Link>
          </>
        ) : mode === 'signup' ? (
          <Link to="/login" className="font-semibold text-accent">
            {t('auth.haveAccount')}
          </Link>
        ) : (
          <Link to="/login" className="font-semibold text-accent">
            {t('auth.backToSignIn')}
          </Link>
        )}
      </div>
    </AuthShell>
  )
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-white/[0.07] bg-panel p-5 shadow-card sm:p-7">
        <div className="flex flex-col items-center">
          <div className="self-end">
            <LanguageSwitcher />
          </div>
          {children}
        </div>
      </div>
    </main>
  )
}
