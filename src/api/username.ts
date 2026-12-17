import { apiGet } from './client'

interface UsernameAvailabilityResponse {
  available: boolean
  valid: boolean
  username: string
}

export async function checkUsernameAvailability(
  username: string,
  options: { signal?: AbortSignal } = {},
): Promise<boolean> {
  const data = await apiGet<UsernameAvailabilityResponse>(
    `/api/usernames/available?username=${encodeURIComponent(username)}`,
    { signal: options.signal },
  )
  return Boolean(data.valid && data.available)
}
