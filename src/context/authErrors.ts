export interface MappedAuthError {
  ok: false
  message: string
}

function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error.toLowerCase()
  if (error instanceof Error) return error.message.toLowerCase()
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string') return message.toLowerCase()
  }
  return ''
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return ''
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code.toLowerCase() : ''
}

/** Maps Supabase Auth errors (including resend/rate-limit failures) to locale keys. */
export function mapAuthError(error: unknown): MappedAuthError {
  const message = errorMessage(error)
  const code = errorCode(error)
  if (message.includes('invalid login credentials')) {
    return { ok: false, message: 'auth.errors.wrongCredentials' }
  }
  if (message.includes('already registered') || message.includes('already exists')) {
    return { ok: false, message: 'auth.errors.emailInUse' }
  }
  if (message.includes('email not confirmed')) {
    return { ok: false, message: 'auth.errors.emailNotConfirmed' }
  }
  if (message.includes('password should be') || message.includes('weak password')) {
    return { ok: false, message: 'auth.errors.passwordShort' }
  }
  if (
    message.includes('rate limit') ||
    message.includes('too many requests') ||
    message.includes('security purposes') ||
    message.includes('only request this after') ||
    code.includes('rate_limit')
  ) {
    return { ok: false, message: 'auth.rateLimited' }
  }
  return { ok: false, message: 'auth.errors.unexpected' }
}
