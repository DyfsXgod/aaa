import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchProfileWithFreshSession, getFreshAccessTokenForUser } from '../src/lib/sessionAccess.ts'
import { emitProfileUpdated, subscribeToProfileUpdates } from '../src/lib/profileUpdates.ts'

function createSessionClient(
  getSession: () => Promise<{
    data: { session: { access_token: string; user: { id: string } } | null }
    error?: unknown
  }>,
) {
  return { auth: { getSession } }
}

test('getFreshAccessTokenForUser returns a token only for the expected active user', async () => {
  const client = createSessionClient(async () => ({
    data: { session: { access_token: ' fresh-token ', user: { id: 'user-a' } } },
    error: null,
  }))

  assert.equal(await getFreshAccessTokenForUser(client, 'user-a'), 'fresh-token')
  assert.equal(await getFreshAccessTokenForUser(client, 'user-b'), null)
  assert.equal(await getFreshAccessTokenForUser(client, null), null)
  assert.equal(await getFreshAccessTokenForUser(null, 'user-a'), null)
})

test('getFreshAccessTokenForUser rejects missing, empty, errored and throwing sessions', async () => {
  const missing = createSessionClient(async () => ({ data: { session: null }, error: null }))
  const empty = createSessionClient(async () => ({
    data: { session: { access_token: '   ', user: { id: 'user-a' } } },
    error: null,
  }))
  const errored = createSessionClient(async () => ({
    data: { session: { access_token: 'token', user: { id: 'user-a' } } },
    error: new Error('session lookup failed'),
  }))
  const throwing = createSessionClient(async () => {
    throw new Error('getSession failed')
  })

  assert.equal(await getFreshAccessTokenForUser(missing, 'user-a'), null)
  assert.equal(await getFreshAccessTokenForUser(empty, 'user-a'), null)
  assert.equal(await getFreshAccessTokenForUser(errored, 'user-a'), null)
  assert.equal(await getFreshAccessTokenForUser(throwing, 'user-a'), null)
})

test('fetchProfileWithFreshSession resolves the session immediately before loading the profile', async () => {
  let token = 'initial-token'
  const client = createSessionClient(async () => ({
    data: { session: { access_token: token, user: { id: 'user-a' } } },
    error: null,
  }))
  const seenTokens: string[] = []
  token = 'refreshed-token'

  const result = await fetchProfileWithFreshSession(client, 'user-a', async (options) => {
    seenTokens.push(options.accessToken)
    return { username: 'Alice', avatarUrl: null, language: null }
  })

  assert.equal(result.ok, true)
  assert.deepEqual(seenTokens, ['refreshed-token'])
  if (result.ok) {
    assert.equal(result.profile.username, 'Alice')
    assert.equal(result.accessToken, 'refreshed-token')
  }
})

test('fetchProfileWithFreshSession distinguishes missing session from transient profile load failures', async () => {
  const missingClient = createSessionClient(async () => ({ data: { session: null }, error: null }))
  const sessionResult = await fetchProfileWithFreshSession(
    missingClient,
    'user-a',
    async () => ({ username: 'Alice' }),
  )
  assert.deepEqual(sessionResult, { ok: false, reason: 'session' })

  const validClient = createSessionClient(async () => ({
    data: { session: { access_token: 'token-a', user: { id: 'user-a' } } },
    error: null,
  }))
  let attempts = 0
  const failed = await fetchProfileWithFreshSession(validClient, 'user-a', async () => {
    attempts += 1
    throw new Error('network error')
  })
  assert.deepEqual(failed, { ok: false, reason: 'load' })
  assert.equal(attempts, 1)

  // A later retry after the profile-load failure succeeds with a fresh token.
  const recovered = await fetchProfileWithFreshSession(validClient, 'user-a', async (options) => {
    attempts += 1
    assert.equal(options.accessToken, 'token-a')
    return { username: 'Alice', avatarUrl: 'https://cdn.example/avatar.webp' }
  })
  assert.equal(recovered.ok, true)
  assert.equal(attempts, 2)
  if (recovered.ok) {
    assert.equal(recovered.profile.avatarUrl, 'https://cdn.example/avatar.webp')
  }
})

test('profile update events deliver the saved avatar URL to subscribers', () => {
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window')
  const previousWindow = (globalThis as { window?: unknown }).window
  const eventTarget = new EventTarget()
  ;(globalThis as { window?: unknown }).window = eventTarget
  try {
    const updates: Array<{ userId: string; username: string | null; avatarUrl: string | null }> = []
    const unsubscribe = subscribeToProfileUpdates((update) => updates.push(update))
    emitProfileUpdated({
      userId: 'user-a',
      username: 'Alice',
      avatarUrl: 'https://cdn.example/avatar.webp',
    })
    assert.deepEqual(updates, [
      {
        userId: 'user-a',
        username: 'Alice',
        avatarUrl: 'https://cdn.example/avatar.webp',
      },
    ])
    unsubscribe()
    emitProfileUpdated({ userId: 'user-a', username: null, avatarUrl: null })
    assert.equal(updates.length, 1)
  } finally {
    if (hadWindow) (globalThis as { window?: unknown }).window = previousWindow
    else delete (globalThis as { window?: unknown }).window
  }
})
