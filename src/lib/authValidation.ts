export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 24

const USERNAME_PATTERN = /^[\p{L}\p{N}_]+$/u

export type UsernameValidation =
  | { valid: true; username: string }
  | { valid: false; reason: 'empty' | 'tooShort' | 'tooLong' | 'invalid' }

export function validateUsernameInput(value: string): UsernameValidation {
  const username = value.trim()
  if (!username) return { valid: false, reason: 'empty' }
  if (username.length < USERNAME_MIN_LENGTH) return { valid: false, reason: 'tooShort' }
  if (username.length > USERNAME_MAX_LENGTH) return { valid: false, reason: 'tooLong' }
  if (!USERNAME_PATTERN.test(username)) return { valid: false, reason: 'invalid' }
  return { valid: true, username }
}

export interface PasswordChecks {
  length: boolean
  letter: boolean
  number: boolean
  valid: boolean
}

export function checkPasswordStrength(password: string): PasswordChecks {
  const checks = {
    length: password.length >= 8,
    letter: /\p{L}/u.test(password),
    number: /\d/.test(password),
  }
  return { ...checks, valid: checks.length && checks.letter && checks.number }
}
