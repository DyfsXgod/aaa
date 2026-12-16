import assert from 'node:assert/strict'
import test from 'node:test'
import { hasNewerSession, signOutWithFallback } from '../src/context/signOut.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('signOut falls back to local scope and clears state when global sign-out rejects', async () => {
  const scopes: Array<string | undefined> = []
  let cleared = 0
  const client = {
    auth: {
      async signOut(options?: { scope?: 'global' | 'local' | 'others' }) {
        scopes.push(options?.scope)
        if (options?.scope === undefined) throw new Error('network down')
        return { error: null }
      },
    },
  }

  const outcome = await signOutWithFallback(client, () => {
    cleared += 1
  })

  assert.deepEqual(scopes, [undefined, 'local'])
  assert.equal(cleared, 1)
  assert.equal(outcome.serverRevoked, false)
  assert.equal(outcome.localCleared, true)
  assert.equal(outcome.timedOut, false)
})

test('signOut falls back to local scope and clears state when global sign-out returns an error', async () => {
  const scopes: Array<string | undefined> = []
  let cleared = 0
  const client = {
    auth: {
      async signOut(options?: { scope?: 'global' | 'local' | 'others' }) {
        scopes.push(options?.scope)
        if (options?.scope === undefined) return { error: new Error('server error') }
        return { error: null }
      },
    },
  }

  const outcome = await signOutWithFallback(client, () => {
    cleared += 1
  })

  assert.deepEqual(scopes, [undefined, 'local'])
  assert.equal(cleared, 1)
  assert.equal(outcome.serverRevoked, false)
  assert.equal(outcome.localCleared, true)
})

test('signOut clears local state even when both sign-out attempts fail', async () => {
  let cleared = 0
  const client = {
    auth: {
      async signOut(): Promise<{ error?: unknown }> {
        throw new Error('offline')
      },
    },
  }

  const outcome = await signOutWithFallback(client, () => {
    cleared += 1
  })

  assert.equal(cleared, 1)
  assert.equal(outcome.serverRevoked, false)
  assert.equal(outcome.localCleared, false)
})

test('signOut clears local state when auth is not configured', async () => {
  let cleared = 0
  const outcome = await signOutWithFallback(null, () => {
    cleared += 1
  })
  assert.equal(cleared, 1)
  assert.equal(outcome.serverRevoked, false)
  assert.equal(outcome.localCleared, true)
})

test('local signOut returning { error } is detected and local React cleanup still runs', async () => {
  const scopes: Array<string | undefined> = []
  let cleared = 0
  const client = {
    auth: {
      async signOut(options?: { scope?: 'global' | 'local' | 'others' }) {
        scopes.push(options?.scope)
        if (options?.scope === undefined) return { error: new Error('global failed') }
        return { error: new Error('storage unavailable') }
      },
    },
  }

  const outcome = await signOutWithFallback(client, () => {
    cleared += 1
  })

  assert.deepEqual(scopes, [undefined, 'local'])
  assert.equal(cleared, 1)
  assert.equal(outcome.serverRevoked, false)
  assert.equal(outcome.localCleared, false)
})

test('a hung global signOut times out and still performs local cleanup', async () => {
  const scopes: Array<string | undefined> = []
  let cleared = 0
  const client = {
    auth: {
      signOut(options?: { scope?: 'global' | 'local' | 'others' }) {
        scopes.push(options?.scope)
        if (options?.scope === undefined) return new Promise<{ error?: unknown }>(() => {})
        return Promise.resolve({ error: null })
      },
    },
  }

  const startedAt = Date.now()
  const outcome = await signOutWithFallback(
    client,
    () => {
      cleared += 1
    },
    { timeoutMs: 25 },
  )
  const elapsed = Date.now() - startedAt

  assert.ok(elapsed < 1000, `signOut should not hang (took ${elapsed}ms)`)
  assert.deepEqual(scopes, [undefined, 'local'])
  assert.equal(cleared, 1)
  assert.equal(outcome.serverRevoked, false)
  assert.equal(outcome.timedOut, true)
  assert.equal(outcome.localCleared, true)
})

test('a newer session arriving during signOut is preserved', async () => {
  const global = deferred<{ error?: unknown }>()
  const scopes: Array<string | undefined> = []
  let cleared = 0
  let newerSession = false
  const client = {
    auth: {
      signOut(options?: { scope?: 'global' | 'local' | 'others' }) {
        scopes.push(options?.scope)
        if (options?.scope === undefined) return global.promise
        return Promise.resolve({ error: null })
      },
    },
  }

  const pending = signOutWithFallback(
    client,
    () => {
      cleared += 1
    },
    {
      timeoutMs: 1000,
      preserveNewerSession: () => newerSession,
    },
  )

  newerSession = true
  global.resolve({ error: new Error('global failed') })

  const outcome = await pending

  // Neither the local fallback nor React cleanup may touch the new session.
  assert.deepEqual(scopes, [undefined])
  assert.equal(cleared, 0)
  assert.equal(outcome.serverRevoked, false)
  assert.equal(outcome.preservedNewerSession, true)
})

test('a newer session arriving after a successful global signOut is still preserved locally', async () => {
  const global = deferred<{ error?: unknown }>()
  let cleared = 0
  let newerSession = false
  const client = {
    auth: {
      signOut() {
        return global.promise
      },
    },
  }

  const pending = signOutWithFallback(
    client,
    () => {
      cleared += 1
    },
    {
      timeoutMs: 1000,
      preserveNewerSession: () => newerSession,
    },
  )

  newerSession = true
  global.resolve({ error: null })

  const outcome = await pending

  assert.equal(cleared, 0)
  assert.equal(outcome.serverRevoked, true)
  assert.equal(outcome.preservedNewerSession, true)
})

test('hasNewerSession detects only a different non-null account', () => {
  assert.equal(hasNewerSession('user-a', null), false)
  assert.equal(hasNewerSession('user-a', 'user-a'), false)
  assert.equal(hasNewerSession('user-a', 'user-b'), true)
  assert.equal(hasNewerSession(null, 'user-b'), true)
})
