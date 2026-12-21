import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  Radio,
  Send,
  Star,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { checkUsernameAvailability } from '../api/username'
import { shouldRedirectToAccount } from '../lib/authNavigation'
import {
  remainingResendCooldown,
  startResendCooldown,
  tickResendCooldown,
  type ResendCooldownState,
} from '../lib/resendCooldown'
import {
  USERNAME_MAX_LENGTH,
  checkPasswordStrength,
  validateUsernameInput,
} from '../lib/authValidation'
import { Logo, LogoMark } from '../components/ui/Logo'
import { Spinner } from '../components/motion/Spinner'
import { LanguageSwitcher } from '../components/layout/LanguageSwitcher'

type AuthMode = 'signin' | 'signup' | 'reset'
type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'error'

const RESEND_COOLDOWN_SECONDS = 60

const inputClass =
  'w-full rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-muted/60 focus:border-accent/45 focus:bg-white/[0.045] focus:ring-2 focus:ring-accent/10'

export function AuthPage({ mode }: { mode: AuthMode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const reduce = useReducedMotion()
  const {
    signIn,
    signUp,
    completePendingSignUp,
    resetPassword,
    updatePassword,
    resendVerificationEmail,
    configured,
    loading,
    user,
    recovery,
    pendingSignUp,
    pendingSignUpChecking,
    pendingSignUpVerified,
    retryPendingSignUpCheck,
  } = useAuth()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [profilePending, setProfilePending] = useState(false)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false)
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'success' | 'error'>('idle')
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = useState<ResendCooldownState | null>(null)
  const [busy, setBusy] = useState(false)
  const availabilitySeq = useRef(0)

  const recoveryMode = mode === 'reset' && recovery
  const isSignup = mode === 'signup'
  const pendingRecovery =
    Boolean(profilePending || pendingSignUp) && (mode === 'signup' || mode === 'signin')
  const resendCooldownSeconds = remainingResendCooldown(resendCooldown, email)
  const pendingCheckFailed =
    Boolean(pendingSignUp) && !pendingSignUpChecking && !pendingSignUpVerified
  const canSubmitPendingRecovery = !pendingSignUp || pendingSignUpVerified
  const passwordChecks = checkPasswordStrength(password)
  const usernameValidation = validateUsernameInput(username)
  const validatedUsername = usernameValidation.valid ? usernameValidation.username : ''

  // Redirect only after the current auth action (including the profile PATCH)
  // has settled. Supabase emits SIGNED_IN before signUp's profile PATCH finishes;
  // redirecting on that event would unmount this page and lose username errors.
  useEffect(() => {
    if (pendingSignUp && mode === 'reset' && !busy) {
      navigate('/signup', { replace: true })
      return
    }
    if (
      shouldRedirectToAccount({
        user,
        busy,
        profilePending: profilePending || Boolean(pendingSignUp),
        recovery,
        mode,
      })
    ) {
      navigate('/account', { replace: true })
    }
  }, [user, busy, profilePending, pendingSignUp, recovery, mode, navigate])

  useEffect(() => {
    // If the coordinator cleared pending signup (for example because another
    // account became active in another tab), drop the stale local flag too.
    if (!pendingSignUp && profilePending) setProfilePending(false)
  }, [pendingSignUp, profilePending])

  useEffect(() => {
    if (!pendingSignUp) return
    setUsername(pendingSignUp.username)
    setEmail(pendingSignUp.email)
    setPassword('')
    setConfirm('')
  }, [pendingSignUp?.userId, pendingSignUp?.email, pendingSignUp?.username])

  useEffect(() => {
    if (!resendCooldown || resendCooldown.seconds <= 0) return
    const timer = window.setTimeout(() => {
      setResendCooldown((current) => tickResendCooldown(current))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  // Debounced availability check with cancellation to avoid stale responses.
  useEffect(() => {
    if (!isSignup) return
    availabilitySeq.current += 1
    const seq = availabilitySeq.current

    if (!username.trim()) {
      setUsernameStatus('idle')
      return
    }
    if (!usernameValidation.valid) {
      setUsernameStatus('invalid')
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setUsernameStatus('checking')
      try {
        const available = await checkUsernameAvailability(validatedUsername, {
          signal: controller.signal,
        })
        if (seq !== availabilitySeq.current) return
        setUsernameStatus(available ? 'available' : 'taken')
      } catch (checkError) {
        if (controller.signal.aborted || seq !== availabilitySeq.current) return
        console.error('[auth] username availability check failed', checkError)
        setUsernameStatus('error')
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [username, isSignup, usernameValidation.valid, validatedUsername])

  if (!configured) {
    return (
      <AuthFrame>
        <div className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-muted">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <p className="mt-5 font-display text-xl font-bold text-white">{t('auth.configuredOff')}</p>
          <Link to="/" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-accent transition hover:text-accentStrong">
            <ArrowLeft className="h-4 w-4" />
            {t('notFound.backHome')}
          </Link>
        </div>
      </AuthFrame>
    )
  }

  if (loading || (pendingSignUp && pendingSignUpChecking)) {
    return (
      <AuthFrame>
        <div className="flex flex-col items-center justify-center py-12">
          <LogoMark className="h-16 motion-safe:animate-pulse" />
          <Spinner className="mt-4 h-6 w-6" label={t('common.loading')} />
          <p className="mt-3 text-sm text-muted">{t('common.loading')}</p>
        </div>
      </AuthFrame>
    )
  }

  if (sessionExpired) {
    return (
      <AuthFrame>
        <div className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-muted">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-white">
            {t('auth.sessionExpired')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {t('auth.sessionExpiredText')}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/login"
              onClick={() => setSessionExpired(false)}
              className="inline-flex items-center justify-center rounded-xl bg-accent px-5 py-3 text-sm font-bold text-ink transition hover:bg-accentStrong active:scale-[0.98]"
            >
              {t('auth.backToSignIn')}
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.03] px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent active:scale-[0.98]"
            >
              {t('notFound.backHome')}
            </Link>
          </div>
        </div>
      </AuthFrame>
    )
  }

  const handleResendVerification = async () => {
    if (resendState === 'sending' || resendCooldownSeconds > 0) return
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setResendState('error')
      setResendMessage('auth.errors.invalidEmail')
      return
    }
    setResendState('sending')
    setResendMessage(null)
    try {
      const result = await resendVerificationEmail(email)
      if (result.ok) {
        setResendState('success')
        setResendMessage(result.message)
        setResendCooldown(startResendCooldown(email, RESEND_COOLDOWN_SECONDS))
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

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSessionExpired(false)
    setError(null)
    setMessage(null)
    setResendState('idle')
    setResendMessage(null)
    setNeedsEmailVerification(false)

    if (pendingRecovery) {
      if (pendingSignUp && !pendingSignUpVerified) {
        setError('auth.pendingSignUpCheckError')
        return
      }
      if (!usernameValidation.valid) {
        setError('auth.errors.usernameInvalid')
        return
      }
    } else if (recoveryMode) {
      if (!passwordChecks.valid) {
        setError('auth.passwordWeak')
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
      if (mode === 'signin' && !password) {
        setError('auth.errors.wrongCredentials')
        return
      }
      if (mode === 'signup') {
        if (!usernameValidation.valid) {
          setError('auth.errors.usernameInvalid')
          return
        }
        if (usernameStatus === 'taken') {
          setError('auth.errors.usernameTaken')
          return
        }
        if (!passwordChecks.valid) {
          setError('auth.passwordWeak')
          return
        }
        if (password !== confirm) {
          setError('auth.errors.passwordMismatch')
          return
        }
      }
    }

    setBusy(true)
    try {
      if (pendingRecovery) {
        const result = await completePendingSignUp(validatedUsername)
        if (!result.ok) {
          setError(result.message)
          setProfilePending(result.profilePending === true)
          if (result.sessionExpired) {
            setSessionExpired(true)
            setNeedsEmailVerification(false)
          }
        } else {
          setProfilePending(false)
          navigate('/account', { replace: true })
        }
        return
      }

      if (recoveryMode) {
        const result = await updatePassword(password)
        if (!result.ok) setError(result.message)
        else {
          setMessage(result.message)
          navigate('/account', { replace: true })
        }
        return
      }

      if (isSignup) {
        // Re-check before creating the auth user when the debounced state is
        // not a fresh "available"; the backend transaction still enforces it.
        if (usernameStatus !== 'available') {
          try {
            const available = await checkUsernameAvailability(validatedUsername)
            if (!available) {
              setUsernameStatus('taken')
              setError('auth.errors.usernameTaken')
              return
            }
            setUsernameStatus('available')
          } catch (checkError) {
            console.error('[auth] username availability check failed', checkError)
            setError('auth.usernameCheckError')
            return
          }
        }
      }

      const result =
        mode === 'signin'
          ? await signIn(email, password)
          : mode === 'signup'
            ? await signUp(email, password, validatedUsername)
            : await resetPassword(email)

      if (!result.ok) {
        setError(result.message)
        setNeedsEmailVerification(
          mode === 'signin' && result.message === 'auth.errors.emailNotConfirmed',
        )
        setProfilePending(result.profilePending === true)
        if (result.sessionExpired) {
          setSessionExpired(true)
        }
      } else if (result.authenticated) {
        setProfilePending(false)
        setNeedsEmailVerification(false)
        navigate('/account', { replace: true })
      } else {
        setProfilePending(false)
        setNeedsEmailVerification(false)
        setMessage(result.message)
      }
    } finally {
      setBusy(false)
    }
  }

  const title = pendingRecovery
    ? t('auth.finishSignUp')
    : recoveryMode
      ? t('auth.recoveryTitle')
      : mode === 'signin'
        ? t('auth.signInCta')
        : mode === 'signup'
          ? t('auth.signUpCta')
          : t('auth.resetTitle')

  const subtitle = pendingRecovery
    ? t('auth.finishSignUpText')
    : recoveryMode
      ? t('auth.recoverySubtitle')
      : mode === 'signin'
        ? t('auth.signInSubtitle')
        : mode === 'signup'
          ? t('auth.signUpSubtitle')
          : t('auth.resetSubtitle')

  const submitLabel = pendingRecovery
    ? t('auth.saveUsername')
    : recoveryMode
      ? t('auth.updatePassword')
      : mode === 'reset'
        ? t('auth.sendLink')
        : mode === 'signup'
          ? t('auth.signUpCta')
          : t('auth.signInCta')

  const usernameMessage =
    usernameStatus === 'checking'
      ? t('auth.usernameChecking')
      : usernameStatus === 'available'
        ? t('auth.usernameAvailable')
        : usernameStatus === 'taken'
          ? t('auth.usernameTaken')
          : usernameStatus === 'invalid'
            ? t('auth.usernameInvalid')
            : usernameStatus === 'error'
              ? t('auth.usernameCheckError')
              : null

  const showUsernameMessage = isSignup && Boolean(username) && usernameMessage
  const fieldMotion = reduce
    ? {}
    : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 } }

  return (
    <AuthFrame>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${mode}-${recoveryMode ? 'recovery' : 'default'}`}
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: reduce ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">{t('logo.tagline')}</p>
              <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {title}
              </h1>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{subtitle}</p>
            </div>
            <Link
              to="/"
              className="hidden shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:bg-white/[0.04] hover:text-white sm:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('notFound.backHome')}
            </Link>
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            {(isSignup || pendingRecovery) && (
              <motion.div {...fieldMotion} transition={{ duration: reduce ? 0 : 0.25 }}>
                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                    {t('auth.username')}
                  </span>
                  <span className="relative block">
                    <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder={t('auth.usernamePlaceholder')}
                      maxLength={USERNAME_MAX_LENGTH}
                      autoComplete="username"
                      aria-label={t('auth.username')}
                      aria-invalid={usernameStatus === 'invalid' || usernameStatus === 'taken'}
                      disabled={busy}
                      className={`${inputClass} ${usernameStatus === 'invalid' || usernameStatus === 'taken' ? 'border-danger/40' : ''} disabled:cursor-not-allowed disabled:opacity-60`}
                      required
                    />
                  </span>
                </label>
                <div className="mt-1.5 flex min-h-[18px] items-center gap-1.5 text-[11px]">
                  {showUsernameMessage ? (
                    <span
                      role="status"
                      aria-live="polite"
                      className={
                        usernameStatus === 'available'
                          ? 'flex items-center gap-1.5 text-accent'
                          : usernameStatus === 'checking'
                            ? 'flex items-center gap-1.5 text-muted'
                            : 'flex items-center gap-1.5 text-danger'
                      }
                    >
                      {usernameStatus === 'checking' && <Loader2 className="h-3 w-3 animate-spin" />}
                      {usernameStatus === 'available' && <CheckCircle2 className="h-3 w-3" />}
                      {usernameStatus === 'taken' && <X className="h-3 w-3" />}
                      {usernameMessage}
                    </span>
                  ) : (
                    <span className="text-muted">{t('auth.usernameHint')}</span>
                  )}
                </div>
              </motion.div>
            )}

            {!recoveryMode && (
              <motion.div {...fieldMotion} transition={{ duration: reduce ? 0 : 0.25, delay: reduce ? 0 : 0.03 }}>
                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                    {t('auth.email')}
                  </span>
                  <span className="relative block">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value)
                        setNeedsEmailVerification(false)
                        if (resendState !== 'idle') {
                          setResendState('idle')
                          setResendMessage(null)
                        }
                      }}
                      disabled={busy || pendingRecovery}
                      className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-60`}
                      autoComplete="email"
                      aria-label={t('auth.email')}
                      required
                    />
                  </span>
                </label>
              </motion.div>
            )}

            {!pendingRecovery && (recoveryMode || mode !== 'reset') && (
              <motion.div {...fieldMotion} transition={{ duration: reduce ? 0 : 0.25, delay: reduce ? 0 : isSignup ? 0.06 : 0.03 }}>
                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                    {recoveryMode ? t('auth.newPassword') : t('auth.password')}
                  </span>
                  <span className="relative block">
                    <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      disabled={busy}
                      className={`${inputClass} pr-11 disabled:cursor-not-allowed disabled:opacity-60`}
                      autoComplete={mode === 'signin' && !recoveryMode ? 'current-password' : 'new-password'}
                      aria-label={recoveryMode ? t('auth.newPassword') : t('auth.password')}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                      className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/[0.06] hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>
                {(isSignup || recoveryMode) && (
                  <div className="mt-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                      {t('auth.passwordRequirementsTitle')}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px]">
                      {[
                        { ok: passwordChecks.length, label: t('auth.passwordReqLength') },
                        { ok: passwordChecks.letter, label: t('auth.passwordReqLetter') },
                        { ok: passwordChecks.number, label: t('auth.passwordReqNumber') },
                      ].map((requirement) => (
                        <li key={requirement.label} className={requirement.ok ? 'flex items-center gap-1.5 text-accent' : 'flex items-center gap-1.5 text-muted'}>
                          {requirement.ok ? <Check className="h-3 w-3" /> : <span className="h-3 w-3 rounded-full border border-current" />}
                          {requirement.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </motion.div>
            )}

            {!pendingRecovery && (recoveryMode || mode === 'signup') && (
              <motion.div {...fieldMotion} transition={{ duration: reduce ? 0 : 0.25, delay: reduce ? 0 : 0.09 }}>
                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                    {t('auth.confirmPassword')}
                  </span>
                  <span className="relative block">
                    <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      disabled={busy}
                      className={`${inputClass} pr-11 disabled:cursor-not-allowed disabled:opacity-60 ${confirm && password !== confirm ? 'border-danger/40' : ''}`}
                      autoComplete="new-password"
                      aria-label={t('auth.confirmPassword')}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((current) => !current)}
                      aria-label={showConfirm ? t('auth.hidePassword') : t('auth.showPassword')}
                      className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/[0.06] hover:text-white"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>
                {confirm && password !== confirm && (
                  <p role="alert" className="mt-1.5 text-[11px] text-danger">
                    {t('auth.errors.passwordMismatch')}
                  </p>
                )}
              </motion.div>
            )}

            {pendingCheckFailed && (
              <div
                role="alert"
                className="rounded-xl border border-danger/20 bg-danger/10 px-3.5 py-3 text-xs leading-relaxed text-danger"
              >
                <p>{t('auth.pendingSignUpCheckError')}</p>
                <button
                  type="button"
                  onClick={retryPendingSignUpCheck}
                  className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent active:scale-[0.98]"
                >
                  {t('auth.retry')}
                </button>
              </div>
            )}

            <AnimatePresence initial={false}>
              {error && (
                <motion.p
                  key={error}
                  role="alert"
                  initial={reduce ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: reduce ? 0 : 0.18 }}
                  className="rounded-xl border border-danger/20 bg-danger/10 px-3.5 py-2.5 text-xs leading-relaxed text-danger"
                >
                  {t(error)}
                </motion.p>
              )}
              {message && (
                <motion.p
                  key={message}
                  role="status"
                  initial={reduce ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: reduce ? 0 : 0.18 }}
                  className="rounded-xl border border-accent/20 bg-accent/10 px-3.5 py-2.5 text-xs leading-relaxed text-accent"
                >
                  {t(message)}
                </motion.p>
              )}
            </AnimatePresence>

            {mode === 'signin' && needsEmailVerification && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3">
                <p className="text-[11px] leading-relaxed text-muted">
                  {t('auth.resendVerificationHint')}
                </p>
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  disabled={resendState === 'sending' || resendCooldownSeconds > 0}
                  className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent disabled:cursor-not-allowed disabled:opacity-60 active:scale-[0.98]"
                >
                  {resendState === 'sending' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {resendState === 'sending'
                    ? t('auth.sending')
                    : resendCooldownSeconds > 0
                      ? t('auth.resendCooldown', { seconds: resendCooldownSeconds })
                      : t('auth.resendVerification')}
                </button>
                <AnimatePresence initial={false}>
                  {resendMessage && (
                    <motion.p
                      key={resendMessage}
                      role={resendState === 'error' ? 'alert' : 'status'}
                      initial={reduce ? false : { opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0, y: -3 }}
                      transition={{ duration: reduce ? 0 : 0.16 }}
                      className={`mt-2 text-[11px] leading-relaxed ${
                        resendState === 'error' ? 'text-danger' : 'text-accent'
                      }`}
                    >
                      {t(resendMessage)}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || (pendingRecovery && !canSubmitPendingRecovery)}
              className="interactive-press flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3.5 text-sm font-bold text-ink shadow-[0_12px_32px_-16px_rgba(0,255,102,0.7)] transition hover:bg-accentStrong disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitLabel}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs">
            {mode === 'signin' ? (
              <>
                <Link to="/account/reset" className="font-semibold text-muted transition hover:text-accent">
                  {t('auth.forgot')}
                </Link>
                <Link to="/signup" className="font-semibold text-accent transition hover:text-accentStrong">
                  {t('auth.noAccount')}
                </Link>
              </>
            ) : mode === 'signup' ? (
              <Link to="/login" className="font-semibold text-accent transition hover:text-accentStrong">
                {t('auth.haveAccount')}
              </Link>
            ) : (
              <Link to="/login" className="font-semibold text-accent transition hover:text-accentStrong">
                {t('auth.backToSignIn')}
              </Link>
            )}
            <Link to="/" className="inline-flex items-center gap-1 text-muted transition hover:text-white sm:hidden">
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('notFound.backHome')}
            </Link>
          </div>
        </motion.div>
      </AnimatePresence>
    </AuthFrame>
  )
}

function AuthFrame({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()

  const features = [
    { icon: Radio, label: t('auth.featureLive') },
    { icon: Star, label: t('auth.featureFavorites') },
    { icon: BarChart3, label: t('auth.featureAnalytics') },
  ]

  return (
    <main className="relative min-h-screen overflow-hidden bg-ink">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 top-[-12rem] h-[34rem] w-[34rem] rounded-full bg-accent/[0.09] blur-[120px]" />
        <div className="absolute -right-24 bottom-[-14rem] h-[30rem] w-[30rem] rounded-full bg-sky-500/[0.06] blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.035)_1px,transparent_0)] [background-size:28px_28px] opacity-60" />
      </div>

      <div className="relative mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-4 py-6 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-10">
        <section className="hidden lg:flex lg:min-h-[calc(100vh-5rem)] lg:flex-col">
          <div className="flex min-h-12 w-full items-center justify-center">
            <Logo size="lg" />
          </div>
          <div className="my-auto max-w-lg py-10">
            <motion.p
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.4 }}
              className="text-[10px] font-bold uppercase tracking-[0.24em] text-accent"
            >
              {t('home.season')}
            </motion.p>
            <motion.h2
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.48, delay: reduce ? 0 : 0.05 }}
              className="mt-4 font-display text-4xl font-extrabold leading-[1.04] tracking-[-0.04em] text-white xl:text-5xl"
            >
              {t('auth.heroTitle')}
            </motion.h2>
            <motion.p
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.48, delay: reduce ? 0 : 0.1 }}
              className="mt-5 max-w-md text-sm leading-relaxed text-slate-400 sm:text-[15px]"
            >
              {t('auth.heroText')}
            </motion.p>
            <motion.ul
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.48, delay: reduce ? 0 : 0.15 }}
              className="mt-8 space-y-3"
            >
              {features.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3 text-sm font-medium text-slate-300">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/15 bg-accent/[0.08] text-accent">
                    <Icon className="h-4 w-4" />
                  </span>
                  {label}
                </li>
              ))}
            </motion.ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="relative mb-4 flex items-center justify-center lg:hidden">
            <Logo compact />
            <div className="absolute right-0 top-1/2 -translate-y-1/2">
              <LanguageSwitcher />
            </div>
          </div>
          <div className="card relative overflow-hidden p-6 shadow-[0_32px_100px_-40px_rgba(0,0,0,.95)] sm:p-8">
            <div className="absolute right-4 top-4 hidden lg:block">
              <LanguageSwitcher />
            </div>
            <div className="pt-1 lg:pt-7">{children}</div>
          </div>
        </section>
      </div>
    </main>
  )
}
