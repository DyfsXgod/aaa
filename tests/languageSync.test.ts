import assert from 'node:assert/strict'
import test from 'node:test'
import { LanguageSyncController, type LanguageSyncRequestOptions } from '../src/i18n/languageSyncController.ts'
import { refreshAccessTokenForUser } from '../src/api/tokenRefresh.ts'
import {
  saveProfileForUser,
  type ProfileSavePayload,
  type ProfileSaveResponse,
} from '../src/api/profileSave.ts'

interface UpdateCall {
  token: string
  language: string
  signal?: AbortSignal
}

interface Gate {
  call: UpdateCall
  resolve: () => void
  reject: (error: unknown) => void
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

export function flush(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

function httpError(status: number): Error & { status: number } {
  return Object.assign(new Error(`HTTP ${status}`), { status })
}

function createFakeApi() {
  const profiles = new Map<string, { language: string | null }>()
  const calls: UpdateCall[] = []
  const gates: Gate[] = []
  const refreshCalls: string[] = []
  let hold = false
  let nextStatuses: number[] = []
  let refreshHandler: (expectedUserId: string) => Promise<string | null> = async () => null

  const api = {
    async updateProfile(
      update: { language: string },
      accessToken: string,
      options?: LanguageSyncRequestOptions,
    ): Promise<unknown> {
      const call: UpdateCall = {
        token: accessToken,
        language: update.language,
        signal: options?.signal,
      }
      calls.push(call)

      const status = nextStatuses.shift()
      if (status !== undefined) throw httpError(status)

      const apply = () => {
        profiles.set(accessToken, { language: update.language })
      }

      if (!hold) {
        apply()
        return profiles.get(accessToken)
      }

      const pending = deferred<unknown>()
      gates.push({
        call,
        resolve: () => {
          apply()
          pending.resolve(profiles.get(accessToken))
        },
        reject: (error) => pending.reject(error),
      })
      return pending.promise
    },
    async refreshAccessToken(expectedUserId: string): Promise<string | null> {
      refreshCalls.push(expectedUserId)
      return refreshHandler(expectedUserId)
    },
  }

  return {
    api,
    calls,
    gates,
    profiles,
    refreshCalls,
    setHold(value: boolean) {
      hold = value
    },
    failNext(status: number) {
      nextStatuses.push(status)
    },
    setRefreshHandler(handler: (expectedUserId: string) => Promise<string | null>) {
      refreshHandler = handler
    },
    resetStatuses() {
      nextStatuses = []
    },
  }
}

test('a stale handler from user A cannot sync after switching to user B', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  controller.setIdentity('user-b')

  const result = await controller.sync('es', 'user-a', 'token-a')

  assert.equal(result, 'stale')
  assert.equal(fake.calls.length, 0)
  assert.equal(fake.refreshCalls.length, 0)
  assert.deepEqual(controller.getSnapshot(), {
    userId: 'user-b',
    status: 'idle',
    language: null,
  })
})

test('a queued language update from user A never updates user B after an account switch', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const first = controller.sync('es', 'user-a', 'token-a')
  await flush()
  const queued = controller.sync('fr', 'user-a', 'token-a')
  await flush()

  // Only the first request has reached the API; the second is still queued.
  assert.deepEqual(fake.calls.map((call) => call.language), ['es'])

  controller.setIdentity('user-b')
  assert.equal(fake.calls[0].signal?.aborted, true)
  fake.gates[0].resolve()
  await Promise.all([first, queued])
  await flush()

  // The queued request for A was dropped and B's profile was never touched.
  assert.deepEqual(fake.calls.map((call) => call.language), ['es'])
  assert.equal(fake.profiles.get('token-a')?.language, 'es')
  assert.equal(fake.profiles.get('token-b'), undefined)
  assert.equal(controller.getSnapshot().userId, 'user-b')
  assert.equal(controller.getSnapshot().status, 'idle')
})

test('an in-flight request from user A that gets 401 after switch is neither refreshed nor retried', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const pending = controller.sync('es', 'user-a', 'expired-token-a')
  await flush()
  assert.equal(fake.calls.length, 1)

  controller.setIdentity('user-b')
  fake.gates[0].reject(httpError(401))

  assert.equal(await pending, 'stale')
  await flush()
  assert.equal(fake.calls.length, 1)
  assert.equal(fake.refreshCalls.length, 0)
  assert.equal(controller.getSnapshot().userId, 'user-b')
  assert.equal(controller.getSnapshot().status, 'idle')
})

test('signing out before a queued task runs prevents the request from being sent', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const first = controller.sync('es', 'user-a', 'token-a')
  await flush()
  const queued = controller.sync('fr', 'user-a', 'token-a')
  await flush()

  controller.setIdentity(null)
  fake.gates[0].resolve()
  await Promise.all([first, queued])
  await flush()

  assert.deepEqual(fake.calls.map((call) => call.language), ['es'])
  assert.equal(controller.getSnapshot().userId, null)
  assert.equal(controller.getSnapshot().status, 'idle')
})

test('two subscribers observe the same shared error state', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const componentA: string[] = []
  const componentB: string[] = []
  controller.subscribe(() => componentA.push(controller.getSnapshot().status))
  controller.subscribe(() => componentB.push(controller.getSnapshot().status))

  const pending = controller.sync('es', 'user-a', 'token-a')
  await flush()
  assert.equal(controller.getSnapshot().status, 'syncing')

  fake.gates[0].reject(new Error('network down'))
  await pending

  assert.equal(controller.getSnapshot().status, 'error')
  assert.deepEqual(componentA, componentB)
  assert.deepEqual(componentA, ['syncing', 'error'])
})

test('rapid language changes send only the latest selection', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')

  const first = controller.sync('es', 'user-a', 'token-a')
  const second = controller.sync('fr', 'user-a', 'token-a')
  const third = controller.sync('pt', 'user-a', 'token-a')
  await Promise.all([first, second, third])

  assert.deepEqual(fake.calls.map((call) => call.language), ['pt'])
  assert.equal(fake.profiles.get('token-a')?.language, 'pt')
  assert.equal(controller.getSnapshot().status, 'synced')
  assert.equal(controller.getSnapshot().language, 'pt')
})

test('a newer choice queued behind an in-flight request wins', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const first = controller.sync('es', 'user-a', 'token-a')
  await flush()
  const second = controller.sync('fr', 'user-a', 'token-a')
  await flush()

  assert.deepEqual(fake.calls.map((call) => call.language), ['es'])
  assert.equal(fake.calls[0].signal?.aborted, true)

  fake.gates[0].resolve()
  await flush()
  assert.deepEqual(fake.calls.map((call) => call.language), ['es', 'fr'])

  fake.gates[1].resolve()
  await Promise.all([first, second])

  assert.equal(fake.profiles.get('token-a')?.language, 'fr')
  assert.equal(controller.getSnapshot().status, 'synced')
  assert.equal(controller.getSnapshot().language, 'fr')
})

test('a failed request does not block the next queued language update', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const statuses: string[] = []
  controller.subscribe(() => statuses.push(controller.getSnapshot().status))

  const first = controller.sync('es', 'user-a', 'token-a')
  await flush()
  const second = controller.sync('fr', 'user-a', 'token-a')
  await flush()

  fake.gates[0].reject(new Error('network down'))
  await flush()

  // The queue continues with the latest request even though the first failed.
  assert.deepEqual(fake.calls.map((call) => call.language), ['es', 'fr'])
  fake.gates[1].resolve()
  await Promise.all([first, second])

  assert.equal(fake.profiles.get('token-a')?.language, 'fr')
  assert.equal(controller.getSnapshot().status, 'synced')
  assert.equal(statuses.includes('error'), false)
})

test('changing users resets the previous user error state', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const pending = controller.sync('es', 'user-a', 'token-a')
  await flush()
  fake.gates[0].reject(new Error('network down'))
  await pending

  assert.equal(controller.getSnapshot().status, 'error')
  assert.equal(controller.getSnapshot().userId, 'user-a')

  controller.setIdentity('user-b')

  assert.deepEqual(controller.getSnapshot(), {
    userId: 'user-b',
    status: 'idle',
    language: null,
  })
})

test('unsubscribing does not cancel an in-flight sync or notify the unmounted component', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.setHold(true)

  let notifications = 0
  const unsubscribe = controller.subscribe(() => {
    notifications += 1
  })

  const pending = controller.sync('es', 'user-a', 'token-a')
  await flush()
  const beforeUnmount = notifications
  unsubscribe()

  fake.gates[0].resolve()
  await pending

  assert.equal(notifications, beforeUnmount)
  assert.equal(fake.profiles.get('token-a')?.language, 'es')
  assert.equal(controller.getSnapshot().status, 'synced')
})

test('a hung language request times out, leaves syncing, and unblocks the queue', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api, requestTimeoutMs: 25 })
  controller.setIdentity('user-a')
  fake.setHold(true)

  const result = await controller.sync('es', 'user-a', 'token-a')

  assert.equal(result, 'error')
  assert.equal(controller.getSnapshot().status, 'error')
  assert.equal(fake.calls[0].signal?.aborted, true)

  fake.setHold(false)
  const next = await controller.sync('fr', 'user-a', 'token-a')

  assert.equal(next, 'ok')
  assert.deepEqual(fake.calls.map((call) => call.language), ['es', 'fr'])
  assert.equal(fake.profiles.get('token-a')?.language, 'fr')
  assert.equal(controller.getSnapshot().status, 'synced')
})

test('401 refreshes the token once for the same user and retries the request', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.failNext(401)
  fake.setRefreshHandler(async () => 'fresh-token-a')

  const result = await controller.sync('es', 'user-a', 'expired-token-a')

  assert.equal(result, 'ok')
  assert.deepEqual(fake.refreshCalls, ['user-a'])
  assert.deepEqual(
    fake.calls.map((call) => ({ token: call.token, language: call.language })),
    [
      { token: 'expired-token-a', language: 'es' },
      { token: 'fresh-token-a', language: 'es' },
    ],
  )
  assert.equal(fake.profiles.get('fresh-token-a')?.language, 'es')
  assert.equal(controller.getSnapshot().status, 'synced')
})

test('401 does not retry more than once', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.failNext(401)
  fake.failNext(401)
  fake.setRefreshHandler(async () => 'fresh-token-a')

  const result = await controller.sync('es', 'user-a', 'expired-token-a')

  assert.equal(result, 'error')
  assert.equal(fake.calls.length, 2)
  assert.equal(fake.refreshCalls.length, 1)
  assert.equal(controller.getSnapshot().status, 'error')
})

test('403 is not retried and does not refresh the session', async () => {
  const fake = createFakeApi()
  const controller = new LanguageSyncController({ api: fake.api })
  controller.setIdentity('user-a')
  fake.failNext(403)

  const result = await controller.sync('es', 'user-a', 'token-a')

  assert.equal(result, 'error')
  assert.equal(fake.calls.length, 1)
  assert.equal(fake.refreshCalls.length, 0)
  assert.equal(controller.getSnapshot().status, 'error')
})

test('refresh helper refuses to refresh or return a token for a different account', async () => {
  let refreshCalls = 0
  const client = {
    auth: {
      async getSession() {
        return {
          data: {
            session: { access_token: 'token-b', user: { id: 'user-b' } },
          },
        }
      },
      async refreshSession() {
        refreshCalls += 1
        return {
          data: {
            session: { access_token: 'fresh-b', user: { id: 'user-b' } },
          },
        }
      },
    },
  }

  assert.equal(await refreshAccessTokenForUser(client, 'user-a'), null)
  assert.equal(refreshCalls, 0)
})

test('refresh helper rejects a token whose account changes during refresh', async () => {
  let refreshCalls = 0
  const client = {
    auth: {
      async getSession() {
        return {
          data: {
            session: { access_token: 'token-a', user: { id: 'user-a' } },
          },
        }
      },
      async refreshSession() {
        refreshCalls += 1
        return {
          data: {
            session: { access_token: 'fresh-b', user: { id: 'user-b' } },
          },
        }
      },
    },
  }

  assert.equal(await refreshAccessTokenForUser(client, 'user-a'), null)
  assert.equal(refreshCalls, 1)
})

test('refresh helper returns a fresh token only for the same user', async () => {
  const client = {
    auth: {
      async getSession() {
        return {
          data: {
            session: { access_token: 'old-a', user: { id: 'user-a' } },
          },
        }
      },
      async refreshSession() {
        return {
          data: {
            session: { access_token: 'fresh-a', user: { id: 'user-a' } },
          },
        }
      },
    },
  }

  assert.equal(await refreshAccessTokenForUser(client, 'user-a'), 'fresh-a')
})

test('saveProfile A result is ignored after user B signs in', async () => {
  const pending = deferred<ProfileSaveResponse>()
  let currentUserId = 'user-a'
  const calls: Array<{ payload: ProfileSavePayload; token: string }> = []

  const resultPromise = saveProfileForUser(
    {
      updateProfile: (payload, options) => {
        calls.push({ payload, token: options.accessToken })
        return pending.promise
      },
    },
    {
      userId: 'user-a',
      accessToken: 'token-a',
      payload: { username: 'Alice', avatarUrl: 'https://example.com/a.png' },
    },
    (userId) => currentUserId === userId,
  )

  assert.equal(calls.length, 1)
  assert.equal(calls[0].token, 'token-a')

  currentUserId = 'user-b'
  pending.resolve({ username: 'Alice', avatarUrl: 'https://example.com/a.png' })

  assert.deepEqual(await resultPromise, { status: 'stale' })
})

test('saveProfile error from the previous user is ignored after account switch', async () => {
  const pending = deferred<ProfileSaveResponse>()
  let currentUserId = 'user-a'

  const resultPromise = saveProfileForUser(
    {
      updateProfile: () => pending.promise,
    },
    {
      userId: 'user-a',
      accessToken: 'token-a',
      payload: { username: 'Alice', avatarUrl: null },
    },
    (userId) => currentUserId === userId,
  )

  currentUserId = 'user-b'
  pending.reject(new Error('network'))

  assert.deepEqual(await resultPromise, { status: 'stale' })
})

test('saveProfile never sends language and uses the captured access token', async () => {
  let capturedPayload: Record<string, unknown> | null = null
  let capturedToken: string | null = null

  const result = await saveProfileForUser(
    {
      updateProfile: async (payload, options) => {
        capturedPayload = { ...payload }
        capturedToken = options.accessToken
        return { username: payload.username, avatarUrl: payload.avatarUrl }
      },
    },
    {
      userId: 'user-a',
      accessToken: 'token-a',
      payload: {
        username: 'Alice',
        avatarUrl: null,
        language: 'es',
      } as unknown as ProfileSavePayload,
    },
    () => true,
  )

  assert.equal(result.status, 'applied')
  assert.deepEqual(Object.keys(capturedPayload ?? {}).sort(), ['avatarUrl', 'username'])
  assert.equal('language' in (capturedPayload ?? {}), false)
  assert.equal(capturedToken, 'token-a')
})
