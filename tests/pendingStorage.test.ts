import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PENDING_SIGNUP_STORAGE_KEY,
  SignUpCoordinator,
  pendingSignUpStorageKey,
} from '../src/context/signUp.ts'
import {
  createResilientPendingStorage,
  type PendingStorageLike,
} from '../src/lib/pendingStorage.ts'

class FakeStorage implements PendingStorageLike {
  data = new Map<string, string>()
  failGet = false
  failSet = false
  failRemove = false
  setItemCalls = 0

  getItem(key: string): string | null {
    if (this.failGet) throw new Error('getItem failed')
    return this.data.has(key) ? this.data.get(key)! : null
  }

  setItem(key: string, value: string): void {
    this.setItemCalls += 1
    if (this.failSet) throw new Error('setItem failed')
    this.data.set(key, value)
  }

  removeItem(key: string): void {
    if (this.failRemove) throw new Error('removeItem failed')
    this.data.delete(key)
  }

  listKeys(): string[] {
    return Array.from(this.data.keys())
  }
}

test('localStorage getter throwing falls back to a probed sessionStorage', () => {
  const session = new FakeStorage()
  const resilient = createResilientPendingStorage(
    () => {
      throw new Error('blocked getter')
    },
    () => session,
  )
  assert.equal(resilient.getMode(), 'sessionStorage')
  resilient.storage.setItem(PENDING_SIGNUP_STORAGE_KEY, 'value')
  assert.equal(resilient.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), 'value')
  assert.equal(session.getItem(PENDING_SIGNUP_STORAGE_KEY), 'value')
  resilient.storage.removeItem(PENDING_SIGNUP_STORAGE_KEY)
  assert.equal(resilient.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)
})

for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
  test(`localStorage probe failure on ${method} falls back to sessionStorage`, () => {
    const local = new FakeStorage()
    if (method === 'getItem') local.failGet = true
    if (method === 'setItem') local.failSet = true
    if (method === 'removeItem') local.failRemove = true
    const session = new FakeStorage()
    const resilient = createResilientPendingStorage(
      () => local,
      () => session,
    )
    assert.equal(resilient.getMode(), 'sessionStorage')
    resilient.storage.setItem('key', 'value')
    assert.equal(resilient.storage.getItem('key'), 'value')
  })
}

test('both storage getters throwing uses in-memory mode without crashing', () => {
  const resilient = createResilientPendingStorage(
    () => {
      throw new Error('local blocked')
    },
    () => {
      throw new Error('session blocked')
    },
  )
  assert.equal(resilient.getMode(), 'memory')
  resilient.storage.setItem('key', 'value')
  assert.equal(resilient.storage.getItem('key'), 'value')
  resilient.storage.removeItem('key')
  assert.equal(resilient.storage.getItem('key'), null)
})

test('storage failing after initialization switches drivers without losing pending in memory', async () => {
  const local = new FakeStorage()
  const session = new FakeStorage()
  const resilient = createResilientPendingStorage(
    () => local,
    () => session,
  )
  assert.equal(resilient.getMode(), 'localStorage')

  const coordinator = new SignUpCoordinator(resilient.storage)
  await coordinator.rememberPendingProfile({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Old_A',
  })
  assert.ok(resilient.storage.getItem(PENDING_SIGNUP_STORAGE_KEY))

  // Primary storage fails at runtime; fallback still receives the next write.
  local.failSet = true
  local.failGet = true
  local.failRemove = true
  await coordinator.rememberPendingProfile({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'New_A',
  })

  assert.equal(resilient.getMode(), 'sessionStorage')
  assert.equal(coordinator.pendingSignUp?.username, 'New_A')
  const stored = JSON.parse(
    session.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null',
  ) as { username?: string; userId?: string } | null
  assert.equal(stored?.userId, 'user-a')
  assert.equal(stored?.username, 'New_A')
  assert.equal(resilient.storage.getItem(PENDING_SIGNUP_STORAGE_KEY)?.includes('New_A'), true)
})

test('sessionStorage getter throwing while localStorage works uses localStorage', () => {
  const local = new FakeStorage()
  const resilient = createResilientPendingStorage(
    () => local,
    () => {
      throw new Error('session blocked')
    },
  )
  assert.equal(resilient.getMode(), 'localStorage')
  resilient.storage.setItem('key', 'value')
  assert.equal(resilient.storage.getItem('key'), 'value')
})

test('runtime getItem failure preserves pending read before failure and does not delete it', () => {
  const local = new FakeStorage()
  const session = new FakeStorage()
  const key = pendingSignUpStorageKey('user-a')
  const record = {
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Name_A',
  }
  local.data.set(key, JSON.stringify(record))
  const resilient = createResilientPendingStorage(
    () => local,
    () => session,
  )
  const coordinator = new SignUpCoordinator(resilient.storage)
  assert.deepEqual(coordinator.pendingSignUp, record)

  local.failGet = true
  const reloaded = coordinator.reloadFromStorage('user-a')
  assert.deepEqual(reloaded, record)
  assert.deepEqual(coordinator.pendingSignUp, record)
  assert.equal(local.data.has(key), true)
  assert.equal(local.failGet, true)
})

test('failed setItem resyncs recovered driver from the last known pending value', async () => {
  const local = new FakeStorage()
  const session = new FakeStorage()
  const resilient = createResilientPendingStorage(
    () => local,
    () => session,
  )
  const coordinator = new SignUpCoordinator(resilient.storage)
  await coordinator.rememberPendingProfile({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Old_A',
  })

  local.failSet = true
  local.failGet = true
  await coordinator.rememberPendingProfile({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'New_A',
  })
  assert.equal(resilient.getMode(), 'sessionStorage')
  const key = pendingSignUpStorageKey('user-a')
  assert.equal((JSON.parse(session.getItem(key) ?? 'null') as { username: string }).username, 'New_A')
  assert.equal((JSON.parse(local.data.get(key) ?? 'null') as { username: string }).username, 'Old_A')

  // Primary storage recovers: the next read applies the dirty write and
  // resynchronizes local storage instead of resurrecting Old_A.
  local.failSet = false
  local.failGet = false
  const reloaded = coordinator.reloadFromStorage('user-a')
  assert.equal(reloaded?.username, 'New_A')
  assert.equal(resilient.getMode(), 'localStorage')
  assert.equal((JSON.parse(local.data.get(key) ?? 'null') as { username: string }).username, 'New_A')
  assert.equal((JSON.parse(session.getItem(key) ?? 'null') as { username: string }).username, 'New_A')
})

test('runtime removeItem failure switches drivers without resurrecting deleted pending', () => {
  const local = new FakeStorage()
  const session = new FakeStorage()
  const resilient = createResilientPendingStorage(
    () => local,
    () => session,
  )
  resilient.storage.setItem('key', 'value')
  local.failRemove = true
  resilient.storage.removeItem('key')
  assert.equal(resilient.getMode(), 'sessionStorage')
  assert.equal(resilient.storage.getItem('key'), null)
  assert.equal(session.data.has('key'), false)

  local.failRemove = false
  assert.equal(resilient.storage.getItem('key'), null)
  assert.equal(local.data.has('key'), false)
  assert.equal(resilient.getMode(), 'localStorage')
})
