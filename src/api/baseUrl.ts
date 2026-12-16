export class ApiConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ApiConfigError'
  }
}

export interface ApiEnv {
  VITE_API_URL?: string
  DEV?: boolean
  /** Local development fallback, supplied only by the dev build. */
  DEV_API_URL?: string
}

/**
 * Resolve the backend API base URL from build-time environment configuration.
 * Local development may use the local backend, but production/Preview builds
 * must provide VITE_API_URL explicitly instead of silently calling localhost.
 */
export function resolveApiBaseUrl(env: ApiEnv): string {
  const configured = typeof env.VITE_API_URL === 'string' ? env.VITE_API_URL.trim() : ''
  if (configured) return configured.replace(/\/+$/, '')
  if (env.DEV && env.DEV_API_URL) return env.DEV_API_URL
  throw new ApiConfigError(
    'VITE_API_URL is required for production and preview builds. Set VITE_API_URL to the backend API URL.',
  )
}
