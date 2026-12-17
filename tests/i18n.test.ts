import assert from 'node:assert/strict'
import test from 'node:test'
import en from '../src/i18n/locales/en.ts'
import ru from '../src/i18n/locales/ru.ts'
import es from '../src/i18n/locales/es.ts'
import pt from '../src/i18n/locales/pt.ts'
import fr from '../src/i18n/locales/fr.ts'

const locales = { en, ru, es, pt, fr }

function flatten(value: unknown, prefix = ''): Array<[string, string]> {
  if (!value || typeof value !== 'object') return [[prefix, String(value ?? '')]]
  return Object.entries(value as Record<string, unknown>).flatMap(([key, nested]) =>
    flatten(nested, prefix ? `${prefix}.${key}` : key),
  )
}

const maps = Object.fromEntries(
  Object.entries(locales).map(([language, locale]) => [language, new Map(flatten(locale))]),
)
const enKeys = new Set(maps.en.keys())

function placeholders(value: string): string[] {
  return [...value.matchAll(/{{\s*([^}]+?)\s*}}/g)].map((match) => match[1]).sort()
}

test('all five locales have identical non-empty key sets', () => {
  for (const [language, map] of Object.entries(maps)) {
    const keys = new Set(map.keys())
    const missing = [...enKeys].filter((key) => !keys.has(key))
    const extra = [...keys].filter((key) => !enKeys.has(key))
    const empty = [...map].filter(([, value]) => !value.trim()).map(([key]) => key)
    assert.deepEqual(missing, [], `${language} is missing keys`)
    assert.deepEqual(extra, [], `${language} has extra keys`)
    assert.deepEqual(empty, [], `${language} has empty translations`)
  }
})

test('interpolation placeholders match across all locales', () => {
  for (const [language, map] of Object.entries(maps)) {
    for (const key of enKeys) {
      assert.deepEqual(
        placeholders(map.get(key) ?? ''),
        placeholders(maps.en.get(key) ?? ''),
        `${language}:${key} placeholders differ`,
      )
    }
  }
})

test('API error, player height and avatar placeholder translations exist in every locale', () => {
  const required = [
    'errors.emptyResponse',
    'errors.invalidResponse',
    'errors.network',
    'errors.requestFailed',
    'errors.unexpectedResponse',
    'errors.timeout',
    'errors.aborted',
    'errors.loadFailed',
    'errors.standingsFailed',
    'errors.liveUnavailable',
    'errors.livePartial',
    'playerDetail.heightValue',
    'account.avatarUrlPlaceholder',
    'account.avatarUpload',
    'account.avatarChooseFile',
    'account.avatarUploadHint',
    'account.avatarOptimizing',
    'account.avatarUploading',
    'account.avatarSaving',
    'account.avatarPreview',
    'account.avatarSave',
    'account.avatarCancel',
    'account.avatarOptimizedDetails',
    'account.avatarUnsupportedFormat',
    'account.avatarFileTooLarge',
    'account.avatarDecodeFailed',
    'account.avatarOptimizeFailed',
    'account.avatarTooLarge',
    'account.avatarUploadFailed',
    'account.avatarSessionExpired',
    'account.avatarSaveFailed',
    'players.xg',
    'auth.username',
    'auth.passwordWeak',
    'auth.resendVerificationHint',
    'auth.resendCooldown',
    'auth.finishSignUp',
    'auth.finishSignUpText',
    'auth.saveUsername',
    'auth.sessionExpired',
    'auth.sessionExpiredText',
    'auth.pendingSignUpCheckError',
    'auth.retry',
    'auth.errors.emailMismatch',
    'auth.errors.passwordChanged',
    'auth.errors.recoveryRequired',
    'auth.errors.identityMismatch',
    'auth.errors.usernameTaken',
    'account.metadataSyncFailed',
    'account.profileSyncInconsistent',
    'favorites.syncError',
    'favorites.retrySync',
    'account.security',
    'favorites.guestEmptyTitle',
    'favorites.authPromptTitle',
    'common.close',
  ]
  for (const [language, map] of Object.entries(maps)) {
    for (const key of required) {
      assert.ok(map.has(key), `${language} is missing ${key}`)
      assert.ok((map.get(key) ?? '').trim().length > 0, `${language}:${key} is empty`)
    }
  }
})
