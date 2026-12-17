import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PENDING_SIGNUP_STORAGE_KEY,
  SignUpCoordinator,
  checkActiveSessionForUser,
  isPendingSignUpStorageKey,
  mapProfileSaveError,
  pendingSignUpForActiveUser,
  pendingSignUpFromUserMetadata,
  pendingSignUpStorageKey,
  resolvePendingSignUpForSession,
  syncPendingUsernameOnSignIn,
  updateUsernameMetadata,
  type PendingSignUpStorage,
  type SignUpAuthClient,
  type SignUpMetadataUpdate,
  type SignUpProfileClient,
  type SignUpSession,
} from '../src/context/signUp.ts'
import { verifyPendingProfile } from '../src/context/pendingVerification.ts'
import { saveProfileForUser } from '../src/api/profileSave.ts'
import { shouldRedirectToAccount } from '../src/lib/authNavigation.ts'
import { mapAuthError } from '../src/context/authErrors.ts'

function httpError(status: number, message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status })
}

function createMemoryStorage() {
  const data = new Map<string, string>()
  const storage: PendingSignUpStorage = {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
    listKeys: () => Array.from(data.keys()),
  }
  return { storage, data }
}

function createHarness() {
  let currentSession: SignUpSession | null = null
  let currentProfileUsername: string | null = null
  let sessionLookupError: Error | null = null
  let sessionLookupResultError: unknown = null
  let includeSessionOnLookupError = false
  let profileFetchGate: Promise<void> | null = null
  let profileUpdateGate: Promise<void> | null = null
  const signUpCalls: Array<{
    email: string
    password: string
    options: { data: { username: string; username_pending?: boolean }; emailRedirectTo: string }
  }> = []
  const profileFetches: Array<{ accessToken: string }> = []
  const updates: Array<{
    payload: { username: string }
    options: { accessToken: string }
  }> = []
  const updateUserCalls: SignUpMetadataUpdate[] = []
  const updateUserFailures: unknown[] = []
  const failures: unknown[] = []

  const auth: SignUpAuthClient = {
    async signUp(input) {
      signUpCalls.push(input)
      const session: SignUpSession = {
        access_token: 'token-1',
        user: { id: 'user-1' },
      }
      currentSession = session
      return { data: { session, user: session.user }, error: null }
    },
    async getSession() {
      if (sessionLookupError) throw sessionLookupError
      if (sessionLookupResultError) {
        return {
          data: {
            session: includeSessionOnLookupError ? currentSession : null,
          },
          error: sessionLookupResultError,
        }
      }
      return { data: { session: currentSession } }
    },
    async updateUser(input) {
      updateUserCalls.push(input.data)
      if (updateUserFailures.length > 0) {
        const failure = updateUserFailures.shift()
        if (failure instanceof Error) throw failure
        return { data: { user: null }, error: failure }
      }
      return { data: {} }
    },
  }

  const profiles: SignUpProfileClient = {
    async fetchProfile(options) {
      profileFetches.push(options)
      if (profileFetchGate) await profileFetchGate
      return { username: currentProfileUsername }
    },
    async updateProfile(payload, options) {
      updates.push({ payload, options })
      if (profileUpdateGate) await profileUpdateGate
      if (failures.length > 0) throw failures.shift()
      currentProfileUsername = payload.username
      return { username: payload.username }
    },
  }

  return {
    auth,
    profiles,
    signUpCalls,
    profileFetches,
    updates,
    updateUserCalls,
    updateUserFailures,
    failures,
    setSession(session: SignUpSession | null) {
      currentSession = session
    },
    setProfileUsername(username: string | null) {
      currentProfileUsername = username
    },
    setSessionLookupError(error: Error | null) {
      sessionLookupError = error
    },
    setSessionLookupResultError(error: unknown, includeSession = false) {
      sessionLookupResultError = error
      includeSessionOnLookupError = includeSession
    },
    setProfileFetchGate(gate: Promise<void> | null) {
      profileFetchGate = gate
    },
    setProfileUpdateGate(gate: Promise<void> | null) {
      profileUpdateGate = gate
    },
  }
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

function createMetadataAuth(initialUserId = 'user-a') {
  let session: SignUpSession | null = {
    access_token: `token-${initialUserId}`,
    user: { id: initialUserId },
  }
  const updateUserCalls: SignUpMetadataUpdate[] = []
  const auth = {
    async getSession() {
      return { data: { session } }
    },
    async updateUser(input: { data: SignUpMetadataUpdate }) {
      updateUserCalls.push(input.data)
      return {
        data: { user: session ? { id: session.user.id } : null },
        error: null,
      }
    },
  }
  return {
    auth,
    updateUserCalls,
    setSession(next: SignUpSession | null) {
      session = next
    },
  }
}

const mapAuthErrorStub = () => ({ ok: false, message: 'auth.errors.unexpected' })
const baseInput = {
  email: 'fan@example.com',
  password: 'football2026',
  username: 'Fan_2026',
  redirectTo: 'https://footly.test/login',
}

test('signup completes after a successful profile PATCH with the captured session token', async () => {
  const harness = createHarness()
  const coordinator = new SignUpCoordinator()

  const result = await coordinator.signUp({
    ...baseInput,
    username: '  Fan_2026 ',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  assert.deepEqual(result, { ok: true, message: 'auth.signUp', authenticated: true })
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.signUpCalls[0].options.data.username, 'Fan_2026')
  assert.equal(harness.signUpCalls[0].options.data.username_pending, true)
  assert.equal(harness.signUpCalls[0].options.emailRedirectTo, 'https://footly.test/login')
  assert.deepEqual(harness.updates, [
    { payload: { username: 'Fan_2026' }, options: { accessToken: 'token-1' } },
  ])
  assert.deepEqual(harness.updateUserCalls, [
    { username: 'Fan_2026', username_pending: false },
  ])
  assert.equal(coordinator.hasPendingProfile, false)
})

test('pending signup A retry with email B is rejected without PATCH or a second auth.signUp', async () => {
  const harness = createHarness()
  harness.failures.push(httpError(409, 'Username is already taken'))
  const coordinator = new SignUpCoordinator()

  const first = await coordinator.signUp({
    ...baseInput,
    username: 'taken_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(first.profilePending, true)

  const retry = await coordinator.signUp({
    ...baseInput,
    email: 'other@example.com',
    username: 'free_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  assert.equal(retry.ok, false)
  assert.equal(retry.message, 'auth.errors.emailMismatch')
  assert.equal(retry.profilePending, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
  assert.equal(coordinator.hasPendingProfile, true)
})

test('pending signup A retry with a different password is rejected and never silently ignored', async () => {
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator()

  const first = await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(first.profilePending, true)

  const changedPassword = await coordinator.signUp({
    ...baseInput,
    password: 'different2026',
    username: 'fresh_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  assert.equal(changedPassword.ok, false)
  assert.equal(changedPassword.message, 'auth.errors.passwordChanged')
  assert.equal(changedPassword.profilePending, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)

  const retry = await coordinator.signUp({
    ...baseInput,
    username: 'fresh_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(retry.ok, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 2)
  assert.equal(harness.updates[1].payload.username, 'fresh_name')
  assert.deepEqual(harness.updateUserCalls, [
    { username: 'fresh_name', username_pending: false },
  ])
})

test('signup keeps usernameTaken and retries PATCH without creating a second auth user', async () => {
  const harness = createHarness()
  harness.failures.push(httpError(409, 'Username is already taken'))
  const coordinator = new SignUpCoordinator()

  const first = await coordinator.signUp({
    ...baseInput,
    username: 'taken_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  assert.equal(first.ok, false)
  assert.equal(first.message, 'auth.errors.usernameTaken')
  assert.equal(first.profilePending, true)
  assert.equal(first.authenticated, undefined)
  assert.equal(coordinator.hasPendingProfile, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal((await harness.auth.getSession()).data.session?.user.id, 'user-1')

  assert.equal(
    shouldRedirectToAccount({
      user: { id: 'user-1' },
      busy: false,
      profilePending: first.profilePending === true,
      recovery: false,
      mode: 'signup',
    }),
    false,
  )

  const retry = await coordinator.signUp({
    ...baseInput,
    username: 'free_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  assert.equal(retry.ok, true)
  assert.equal(retry.authenticated, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 2)
  assert.deepEqual(harness.updates[1], {
    payload: { username: 'free_name' },
    options: { accessToken: 'token-1' },
  })
  assert.deepEqual(harness.updateUserCalls, [
    { username: 'free_name', username_pending: false },
  ])
  assert.equal(coordinator.hasPendingProfile, false)
})

test('signup network failure keeps the auth user and retries the profile PATCH', async () => {
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator()

  const first = await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  assert.equal(first.ok, false)
  assert.equal(first.message, 'auth.errors.profileSaveFailed')
  assert.equal(first.profilePending, true)
  assert.equal(coordinator.hasPendingProfile, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal((await harness.auth.getSession()).data.session?.user.id, 'user-1')

  const retry = await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  assert.deepEqual(retry, { ok: true, message: 'auth.signUp', authenticated: true })
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 2)
  assert.equal(coordinator.hasPendingProfile, false)
})

test('switching active user A to B resets pending A and never patches B', async () => {
  const harness = createHarness()
  harness.failures.push(httpError(409, 'Username is already taken'))
  const coordinator = new SignUpCoordinator(createMemoryStorage().storage)

  await coordinator.signUp({
    ...baseInput,
    username: 'taken_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(coordinator.hasPendingProfile, true)

  harness.setSession({ access_token: 'token-b', user: { id: 'user-b' } })
  coordinator.syncActiveUser('user-b')
  assert.equal(coordinator.hasPendingProfile, false)
  assert.equal(coordinator.pendingSignUp, null)

  // Defensive check: even if a pending record is created for A and the session
  // silently switches to B before the next signUp call, B is never patched.
  const secondHarness = createHarness()
  secondHarness.failures.push(httpError(409, 'Username is already taken'))
  const second = new SignUpCoordinator(createMemoryStorage().storage)
  await second.signUp({
    ...baseInput,
    username: 'taken_name',
    auth: secondHarness.auth,
    profiles: secondHarness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  secondHarness.setSession({ access_token: 'token-b', user: { id: 'user-b' } })
  const retry = await second.signUp({
    ...baseInput,
    username: 'free_name',
    auth: secondHarness.auth,
    profiles: secondHarness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(retry.ok, false)
  assert.equal(secondHarness.signUpCalls.length, 1)
  assert.equal(secondHarness.updates.length, 1)
  assert.equal(second.hasPendingProfile, false)
})

test('page reload restores pending signup from localStorage and finishes PATCH without auth.signUp', async () => {
  const memory = createMemoryStorage()
  const firstHarness = createHarness()
  firstHarness.failures.push(httpError(409, 'Username is already taken'))
  const firstCoordinator = new SignUpCoordinator(memory.storage)

  await firstCoordinator.signUp({
    ...baseInput,
    username: 'taken_name',
    auth: firstHarness.auth,
    profiles: firstHarness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  const raw = memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY)
  assert.ok(raw)
  const stored = JSON.parse(raw) as Record<string, unknown>
  assert.deepEqual(Object.keys(stored).sort(), ['email', 'userId', 'username'])
  assert.equal('password' in stored, false)
  assert.equal('access_token' in stored, false)
  assert.equal('refresh_token' in stored, false)

  // Simulate a page reload: new coordinator instance reading the same storage.
  const restored = new SignUpCoordinator(memory.storage)
  assert.deepEqual(restored.pendingSignUp, {
    userId: 'user-1',
    email: 'fan@example.com',
    username: 'taken_name',
  })

  const result = await restored.completePendingSignUp({
    username: 'fresh_name',
    auth: firstHarness.auth,
    profiles: firstHarness.profiles,
  })

  assert.deepEqual(result, { ok: true, message: 'auth.signUp', authenticated: true })
  assert.equal(firstHarness.signUpCalls.length, 1)
  assert.equal(firstHarness.updates.length, 2)
  assert.equal(firstHarness.updates[1].payload.username, 'fresh_name')
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)
  assert.equal(restored.hasPendingProfile, false)
})

test('logout clears pending signup so stale state cannot be retried', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(memory.storage)

  await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(coordinator.hasPendingProfile, true)
  assert.ok(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY))

  harness.setSession(null)
  coordinator.syncActiveUser(null)
  assert.equal(coordinator.hasPendingProfile, false)
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)

  const retry = await coordinator.completePendingSignUp({
    username: 'free_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.equal(retry.ok, false)
  assert.equal(harness.updates.length, 1)
})

test('sign-in metadata sync completes pending profile and treats profile username as truth', async () => {
  const calls: Array<{ username: string; token: string }> = []
  const authHarness = createMetadataAuth('user-a')
  const updateProfile = async (
    payload: { username: string },
    options: { accessToken: string },
  ) => {
    calls.push({ username: payload.username, token: options.accessToken })
  }

  const synced = await syncPendingUsernameOnSignIn({
    metadata: { username: 'Fan_2026', username_pending: true },
    profileUsername: null,
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile,
  })
  assert.deepEqual(synced, {
    ok: true,
    synced: true,
    profileComplete: true,
    metadataSynced: true,
  })
  assert.deepEqual(calls, [{ username: 'Fan_2026', token: 'token-user-a' }])
  assert.deepEqual(authHarness.updateUserCalls, [
    { username: 'Fan_2026', username_pending: false },
  ])

  // A pending record restored from metadata is completed and can be cleared.
  const memory = createMemoryStorage()
  const coordinator = new SignUpCoordinator(memory.storage)
  coordinator.restorePending({ userId: 'user-a', email: 'fan@example.com', username: 'Fan_2026' })
  if (synced.profileComplete) coordinator.clearPending('user-a')
  assert.equal(coordinator.hasPendingProfile, false)
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)

  // Profile already has username: metadata must not overwrite it; metadata is
  // reconciled in the opposite direction.
  calls.length = 0
  authHarness.updateUserCalls.length = 0
  const profileTruth = await syncPendingUsernameOnSignIn({
    metadata: { username: 'Old_Name', username_pending: true },
    profileUsername: 'Profile_New',
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile,
  })
  assert.deepEqual(profileTruth, {
    ok: true,
    synced: false,
    profileComplete: true,
    metadataSynced: true,
  })
  assert.equal(calls.length, 0)
  assert.deepEqual(authHarness.updateUserCalls, [
    { username: 'Profile_New', username_pending: false },
  ])

  // A username intentionally cleared from the profile is not restored from old
  // non-pending metadata.
  authHarness.updateUserCalls.length = 0
  const cleared = await syncPendingUsernameOnSignIn({
    metadata: { username: 'Old_Name', username_pending: false },
    profileUsername: null,
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile,
  })
  assert.deepEqual(cleared, {
    ok: true,
    synced: false,
    profileComplete: false,
    metadataSynced: true,
  })
  assert.equal(calls.length, 0)
  assert.equal(authHarness.updateUserCalls.length, 0)
})

test('sign-in pending profile conflict is surfaced for recovery', async () => {
  const authHarness = createMetadataAuth('user-a')
  const result = await syncPendingUsernameOnSignIn({
    metadata: { username: 'taken_name', username_pending: true },
    profileUsername: null,
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile: async () => {
      throw httpError(409, 'Username is already taken')
    },
  })
  assert.equal(result.ok, false)
  assert.equal(result.message, 'auth.errors.usernameTaken')
  assert.equal(result.pendingUsername, 'taken_name')
  assert.equal(authHarness.updateUserCalls.length, 0)
})

test('auth page does not redirect while submitting or while signup profile PATCH is pending', () => {
  const base = {
    user: { id: 'user-1' },
    busy: false,
    profilePending: false,
    recovery: false,
    mode: 'signup' as const,
  }

  assert.equal(shouldRedirectToAccount(base), true)
  assert.equal(shouldRedirectToAccount({ ...base, busy: true }), false)
  assert.equal(shouldRedirectToAccount({ ...base, profilePending: true }), false)
  assert.equal(shouldRedirectToAccount({ ...base, mode: 'reset' }), false)
  assert.equal(shouldRedirectToAccount({ ...base, recovery: true }), false)
  assert.equal(shouldRedirectToAccount({ ...base, user: null }), false)
})

test('profile save errors map to distinct localized username and generic messages', () => {
  assert.equal(
    mapProfileSaveError(httpError(409, 'Username is already taken')),
    'auth.errors.usernameTaken',
  )
  assert.equal(
    mapProfileSaveError(httpError(400, 'Username must be 3-24 characters')),
    'auth.errors.usernameInvalid',
  )
  assert.equal(
    mapProfileSaveError(new Error('Network request failed')),
    'auth.errors.profileSaveFailed',
  )
})

test('auth errors map Supabase resend rate limits and unconfirmed email states', () => {
  assert.deepEqual(
    mapAuthError(new Error('For security purposes, you can only request this after 52 seconds.')),
    { ok: false, message: 'auth.rateLimited' },
  )
  assert.deepEqual(
    mapAuthError({ message: 'Too many requests', code: 'over_email_send_rate_limit' }),
    { ok: false, message: 'auth.rateLimited' },
  )
  assert.deepEqual(mapAuthError(new Error('Email not confirmed')), {
    ok: false,
    message: 'auth.errors.emailNotConfirmed',
  })
})

test('closing a tab and opening a new tab restores pending signup from local storage', async () => {
  const memory = createMemoryStorage()
  const firstHarness = createHarness()
  firstHarness.failures.push(httpError(409, 'Username is already taken'))
  const firstTab = new SignUpCoordinator(memory.storage)

  await firstTab.signUp({
    ...baseInput,
    username: 'taken_name',
    auth: firstHarness.auth,
    profiles: firstHarness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  // Same localStorage contents are available in a brand-new tab.
  const secondTab = new SignUpCoordinator(memory.storage)
  assert.deepEqual(secondTab.pendingSignUp, {
    userId: 'user-1',
    email: 'fan@example.com',
    username: 'taken_name',
  })
  secondTab.syncActiveUser('user-1')

  const result = await secondTab.completePendingSignUp({
    username: 'new_tab_name',
    auth: firstHarness.auth,
    profiles: firstHarness.profiles,
  })
  assert.equal(result.ok, true)
  assert.equal(result.authenticated, true)
  assert.equal(firstHarness.signUpCalls.length, 1)
  assert.equal(firstHarness.updates.length, 2)
  assert.equal(firstHarness.updates[1].payload.username, 'new_tab_name')
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)
})

test('pending signup can be restored from user metadata when local storage is empty', async () => {
  const candidate = pendingSignUpFromUserMetadata({
    id: 'user-1',
    email: 'Fan@Example.com ',
    user_metadata: { username: 'Fan_2026', username_pending: true },
  })
  assert.deepEqual(candidate, {
    userId: 'user-1',
    email: 'fan@example.com',
    username: 'Fan_2026',
  })
  assert.equal(
    pendingSignUpFromUserMetadata({
      id: 'user-1',
      email: 'fan@example.com',
      user_metadata: { username: 'Fan_2026', username_pending: false },
    }),
    null,
  )
  assert.equal(pendingSignUpForActiveUser(candidate, 'user-b'), null)
  assert.deepEqual(pendingSignUpForActiveUser(candidate, 'user-1'), candidate)
  const userWithPendingMetadata = {
    id: 'user-1',
    email: 'fan@example.com',
    user_metadata: { username: 'Fan_2026', username_pending: true },
  }
  assert.deepEqual(
    resolvePendingSignUpForSession(null, userWithPendingMetadata),
    candidate,
  )
  assert.equal(
    resolvePendingSignUpForSession(
      { userId: 'user-2', email: 'other@example.com', username: 'Other' },
      userWithPendingMetadata,
    )?.userId,
    'user-1',
  )
  assert.equal(
    resolvePendingSignUpForSession(candidate, {
      id: 'user-2',
      email: 'other@example.com',
      user_metadata: {},
    }),
    null,
  )

  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.setSession({ access_token: 'token-1', user: { id: 'user-1' } })
  const coordinator = new SignUpCoordinator(memory.storage)
  assert.equal(coordinator.pendingSignUp, null)
  coordinator.restorePending(candidate!)

  const result = await coordinator.completePendingSignUp({
    username: 'metadata_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.equal(result.ok, true)
  assert.equal(harness.signUpCalls.length, 0)
  assert.equal(harness.profileFetches.length, 1)
  assert.equal(harness.updates.length, 1)
  assert.equal(harness.updates[0].payload.username, 'metadata_name')
})

test('two tabs for the same user share pending completion; another user never adopts it', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const tabOne = new SignUpCoordinator(memory.storage)
  const tabTwo = new SignUpCoordinator(memory.storage)

  await tabOne.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(tabTwo.reloadFromStorage()?.userId, 'user-1')
  tabTwo.syncActiveUser('user-1')
  assert.equal(tabTwo.hasPendingProfile, true)

  // Tab 2 completes/saves; tab 1 observes localStorage removal.
  const completed = await tabTwo.completePendingSignUp({
    username: 'shared_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.equal(completed.ok, true)
  assert.equal(tabOne.pendingSignUp?.username, 'Fan_2026')
  assert.equal(tabOne.reloadFromStorage(), null)
  assert.equal(tabOne.hasPendingProfile, false)

  // Simulate another pending record owned by A seen by a tab with session B.
  const otherMemory = createMemoryStorage()
  const harnessA = createHarness()
  harnessA.failures.push(new Error('Network request failed'))
  const tabA = new SignUpCoordinator(otherMemory.storage)
  await tabA.signUp({
    ...baseInput,
    auth: harnessA.auth,
    profiles: harnessA.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  const tabB = new SignUpCoordinator(otherMemory.storage)
  assert.equal(tabB.reloadFromStorage()?.userId, 'user-1')
  tabB.syncActiveUser('user-2')
  assert.equal(tabB.hasPendingProfile, false)
  // Tab B must not delete pending A merely because it has a different session.
  const preserved = JSON.parse(
    otherMemory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null',
  ) as { userId?: string } | null
  assert.equal(preserved?.userId, 'user-1')
  assert.equal(pendingSignUpForActiveUser(tabA.pendingSignUp, 'user-2'), null)
  // Clearing as B must also leave A's pending untouched.
  tabB.clearPending('user-2')
  assert.equal(
    (JSON.parse(otherMemory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null') as {
      userId?: string
    }).userId,
    'user-1',
  )
})

test('switching user during pending recovery does not adopt pending A or patch B and preserves A storage', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(memory.storage)
  await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  harness.setSession({ access_token: 'token-b', user: { id: 'user-b' } })
  coordinator.syncActiveUser('user-b')
  assert.equal(coordinator.hasPendingProfile, false)
  // Pending A remains stored for its owner/other tabs, but is not active here.
  assert.ok(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY))

  const result = await coordinator.completePendingSignUp({
    username: 'b_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.equal(result.ok, false)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
})

test('stale recovery does not patch OldName over NewName saved in another tab/AccountPage', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(httpError(409, 'Username is already taken'))
  const coordinator = new SignUpCoordinator(memory.storage)
  await coordinator.signUp({
    ...baseInput,
    username: 'OldName',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(coordinator.pendingSignUp?.username, 'OldName')

  // NewName was saved by AccountPage/another tab after pending was created.
  harness.setProfileUsername('NewName')
  const fetchCountBefore = harness.profileFetches.length
  const updateCountBefore = harness.updates.length
  const result = await coordinator.completePendingSignUp({
    username: 'OldName',
    auth: harness.auth,
    profiles: harness.profiles,
  })

  assert.equal(result.ok, true)
  assert.equal(harness.profileFetches.length, fetchCountBefore + 1)
  assert.equal(harness.updates.length, updateCountBefore)
  assert.equal(harness.profileFetches.at(-1)?.accessToken, 'token-1')
  assert.equal(coordinator.hasPendingProfile, false)
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)
  assert.deepEqual(harness.updateUserCalls.at(-1), {
    username: 'NewName',
    username_pending: false,
  })
})

test('getSession exception during pending retry keeps pending and does not call auth.signUp or PATCH', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(memory.storage)
  await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  harness.setSessionLookupError(new Error('storage unavailable'))
  const retry = await coordinator.signUp({
    ...baseInput,
    username: 'retry_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(retry.ok, false)
  assert.equal(retry.message, 'auth.errors.profileSaveFailed')
  assert.equal(retry.profilePending, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
  assert.equal(coordinator.hasPendingProfile, true)
  assert.ok(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY))

  // Confirmed absent session returns an explicit expired state and clears pending.
  harness.setSessionLookupError(null)
  harness.setSession(null)
  const expired = await coordinator.completePendingSignUp({
    username: 'retry_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.equal(expired.ok, false)
  assert.equal(expired.sessionExpired, true)
  assert.equal(expired.message, 'auth.sessionExpired')
  assert.equal(coordinator.hasPendingProfile, false)
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
})

test('confirmed missing session on pending signUp does not create a second auth user', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(memory.storage)
  await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  harness.setSession(null)
  const retry = await coordinator.signUp({
    ...baseInput,
    username: 'retry_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(retry.ok, false)
  assert.equal(retry.message, 'auth.sessionExpired')
  assert.equal(retry.sessionExpired, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
  assert.equal(coordinator.hasPendingProfile, false)
})

test('without Web Crypto a normal pending signUp retry is blocked and recovery is used instead', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(memory.storage, {
    passwordFingerprint: async () => null,
  })
  const first = await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(first.profilePending, true)

  const retry = await coordinator.signUp({
    ...baseInput,
    username: 'other_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(retry.ok, false)
  assert.equal(retry.message, 'auth.errors.recoveryRequired')
  assert.equal(retry.profilePending, true)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
  assert.equal(coordinator.hasPendingProfile, true)

  const recovered = await coordinator.completePendingSignUp({
    username: 'recovered_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.equal(recovered.ok, true)
  assert.equal(harness.updates.length, 2)
  assert.equal(harness.updates[1].payload.username, 'recovered_name')
})

test('updateUser errors are detected and a failed metadata clear blocks profile clear', async () => {
  const failedResponse = createMetadataAuth('user-a')
  failedResponse.auth.updateUser = async () => ({
    data: { user: null },
    error: { message: 'metadata failed' },
  })
  assert.deepEqual(
    await updateUsernameMetadata(
      failedResponse.auth,
      'user-a',
      { username: null, username_pending: false },
    ),
    { ok: false, reason: 'update-failed' },
  )

  const thrown = createMetadataAuth('user-a')
  thrown.auth.updateUser = async () => {
    throw new Error('network down')
  }
  assert.deepEqual(
    await updateUsernameMetadata(
      thrown.auth,
      'user-a',
      { username: null, username_pending: false },
    ),
    { ok: false, reason: 'update-failed' },
  )

  const calls: string[] = []
  const outcome = await saveProfileForUser(
    {
      updateProfile: async (payload) => {
        calls.push(`patch:${payload.username ?? 'null'}`)
        return { username: payload.username, avatarUrl: payload.avatarUrl }
      },
    },
    {
      userId: 'user-1',
      accessToken: 'token-1',
      payload: { username: null, avatarUrl: null },
    },
    () => true,
    {
      syncUsernameMetadata: async (username, expectedUserId) => {
        calls.push(`metadata:${username ?? 'null'}:${expectedUserId}`)
        return false
      },
    },
  )

  assert.deepEqual(outcome, { status: 'metadata-error' })
  assert.deepEqual(calls, ['metadata:null:user-1'])
})

test('pending profile verification ignores a stale fetch after switching from A to B', async () => {
  const authHarness = createMetadataAuth('user-a')
  const gate = deferred()
  let requestCurrent = true
  let activeUserId = 'user-a'
  const cleared: string[] = []

  const pending = verifyPendingProfile({
    expectedUserId: 'user-a',
    accessToken: 'token-user-a',
    isRequestCurrent: () => requestCurrent,
    getActiveUserId: () => activeUserId,
    fetchProfile: async () => {
      await gate.promise
      return { username: 'Profile_A' }
    },
    auth: authHarness.auth,
    updateMetadata: updateUsernameMetadata,
    clearPending: (userId) => cleared.push(userId),
  })

  // Account switches to B while the old profile request is still in flight.
  requestCurrent = false
  activeUserId = 'user-b'
  authHarness.setSession({ access_token: 'token-user-b', user: { id: 'user-b' } })
  gate.resolve()
  assert.deepEqual(await pending, { status: 'stale' })
  assert.equal(authHarness.updateUserCalls.length, 0)
  assert.deepEqual(cleared, [])
})

test('verification checks the actual Supabase session even when React-style guards are stale', async () => {
  const authHarness = createMetadataAuth('user-a')
  const gate = deferred()
  // Simulate React refs not yet updated even though the real session is B.
  const pending = verifyPendingProfile({
    expectedUserId: 'user-a',
    accessToken: 'token-user-a',
    isRequestCurrent: () => true,
    getActiveUserId: () => 'user-a',
    fetchProfile: async () => {
      await gate.promise
      return { username: 'Profile_A' }
    },
    auth: authHarness.auth,
    updateMetadata: updateUsernameMetadata,
    clearPending: () => {},
  })
  authHarness.setSession({ access_token: 'token-user-b', user: { id: 'user-b' } })
  gate.resolve()
  assert.deepEqual(await pending, { status: 'stale' })
  assert.equal(authHarness.updateUserCalls.length, 0)
})

test('completePendingSignUp A switching to B during PATCH never updates B metadata', async () => {
  const authHarness = createMetadataAuth('user-a')
  const gate = deferred()
  let patchCalls = 0
  const profiles: SignUpProfileClient = {
    fetchProfile: async () => ({ username: null }),
    updateProfile: async (payload) => {
      patchCalls += 1
      await gate.promise
      return { username: payload.username }
    },
  }
  const coordinator = new SignUpCoordinator(createMemoryStorage().storage)
  coordinator.restorePending({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Old_A',
  })

  const operation = coordinator.completePendingSignUp({
    username: 'New_A',
    auth: authHarness.auth,
    profiles,
  })
  await flushMicrotasks()
  assert.equal(patchCalls, 1)
  authHarness.setSession({ access_token: 'token-user-b', user: { id: 'user-b' } })
  gate.resolve()

  const result = await operation
  assert.equal(result.ok, false)
  assert.equal(result.message, 'auth.errors.identityMismatch')
  assert.equal(authHarness.updateUserCalls.length, 0)
})

test('signup retry A switching to B during profile check never patches or updates metadata', async () => {
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(createMemoryStorage().storage)
  await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(harness.updates.length, 1)

  const gate = deferred()
  harness.setProfileFetchGate(gate.promise)
  const retry = coordinator.signUp({
    ...baseInput,
    username: 'Retry_A',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  await flushMicrotasks()
  harness.setSession({ access_token: 'token-b', user: { id: 'user-b' } })
  gate.resolve()

  const result = await retry
  assert.equal(result.ok, false)
  assert.equal(result.message, 'auth.errors.identityMismatch')
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
  assert.equal(harness.updateUserCalls.length, 0)
})

test('signIn username sync switching from A to B during profile update never touches B metadata', async () => {
  const authHarness = createMetadataAuth('user-a')
  const gate = deferred()
  const operation = syncPendingUsernameOnSignIn({
    metadata: { username: 'Pending_A', username_pending: true },
    profileUsername: null,
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile: async () => {
      await gate.promise
    },
  })
  await flushMicrotasks()
  authHarness.setSession({ access_token: 'token-user-b', user: { id: 'user-b' } })
  gate.resolve()

  const result = await operation
  assert.equal(result.ok, false)
  assert.equal(result.message, 'auth.errors.identityMismatch')
  assert.equal(authHarness.updateUserCalls.length, 0)
})

test('updateUsernameMetadata rejects pre-check, response-user and post-check identity mismatches', async () => {
  const preMismatch = createMetadataAuth('user-b')
  assert.deepEqual(
    await updateUsernameMetadata(preMismatch.auth, 'user-a', {
      username: 'A',
      username_pending: false,
    }),
    { ok: false, reason: 'identity-mismatch' },
  )
  assert.equal(preMismatch.updateUserCalls.length, 0)

  const responseMismatch = createMetadataAuth('user-a')
  responseMismatch.auth.updateUser = async (input) => {
    responseMismatch.updateUserCalls.push(input.data)
    return { data: { user: { id: 'user-b' } }, error: null }
  }
  assert.deepEqual(
    await updateUsernameMetadata(responseMismatch.auth, 'user-a', {
      username: 'A',
      username_pending: false,
    }),
    { ok: false, reason: 'identity-mismatch' },
  )
  assert.equal(responseMismatch.updateUserCalls.length, 1)

  const postMismatch = createMetadataAuth('user-a')
  postMismatch.auth.updateUser = async (input) => {
    postMismatch.updateUserCalls.push(input.data)
    postMismatch.setSession({
      access_token: 'token-user-b',
      user: { id: 'user-b' },
    })
    return { data: { user: { id: 'user-a' } }, error: null }
  }
  assert.deepEqual(
    await updateUsernameMetadata(postMismatch.auth, 'user-a', {
      username: 'A',
      username_pending: false,
    }),
    { ok: false, reason: 'identity-mismatch' },
  )
  assert.equal(postMismatch.updateUserCalls.length, 1)
})

test('getSession result error keeps pending and blocks signup retry/PATCH until recovery', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(memory.storage)

  await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(coordinator.hasPendingProfile, true)
  assert.equal(harness.updates.length, 1)

  // Result-level error with session null must not be treated as confirmed logout.
  harness.setSessionLookupResultError({ message: 'session storage unavailable' }, false)
  const retry = await coordinator.signUp({
    ...baseInput,
    username: 'retry_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.equal(retry.ok, false)
  assert.equal(retry.profilePending, true)
  assert.equal(retry.sessionExpired, undefined)
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 1)
  assert.equal(coordinator.hasPendingProfile, true)
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-1')))

  // Result-level error even alongside a returned session is unavailable, never ok
  // and never identity-mismatch, and must not allow updateUser.
  harness.setSessionLookupResultError({ message: 'session storage unavailable' }, true)
  assert.equal(await checkActiveSessionForUser(harness.auth, 'user-1'), 'unavailable')
  assert.deepEqual(
    await updateUsernameMetadata(harness.auth, 'user-1', {
      username: 'retry_name',
      username_pending: false,
    }),
    { ok: false, reason: 'unavailable' },
  )
  assert.equal(harness.updateUserCalls.length, 0)

  // Once getSession recovers, the pending operation can be retried normally.
  harness.setSessionLookupResultError(null)
  const recovered = await coordinator.signUp({
    ...baseInput,
    username: 'retry_name',
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })
  assert.deepEqual(recovered, {
    ok: true,
    message: 'auth.signUp',
    authenticated: true,
  })
  assert.equal(harness.signUpCalls.length, 1)
  assert.equal(harness.updates.length, 2)
  assert.deepEqual(harness.updateUserCalls, [
    { username: 'retry_name', username_pending: false },
  ])
})

test('completePendingSignUp treats getSession result error as unavailable and preserves pending', async () => {
  const memory = createMemoryStorage()
  const harness = createHarness()
  harness.failures.push(new Error('Network request failed'))
  const coordinator = new SignUpCoordinator(memory.storage)
  await coordinator.signUp({
    ...baseInput,
    auth: harness.auth,
    profiles: harness.profiles,
    mapAuthError: mapAuthErrorStub,
  })

  harness.setSessionLookupResultError({ message: 'refresh failed' }, true)
  const blocked = await coordinator.completePendingSignUp({
    username: 'recovered_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.equal(blocked.ok, false)
  assert.equal(blocked.profilePending, true)
  assert.equal(blocked.sessionExpired, undefined)
  assert.equal(coordinator.hasPendingProfile, true)
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-1')))
  assert.equal(harness.updates.length, 1)

  harness.setSessionLookupResultError(null)
  const retry = await coordinator.completePendingSignUp({
    username: 'recovered_name',
    auth: harness.auth,
    profiles: harness.profiles,
  })
  assert.deepEqual(retry, { ok: true, message: 'auth.signUp', authenticated: true })
  assert.equal(harness.updates.length, 2)
})

test('updateUsernameMetadata returns unavailable for getSession result errors and succeeds after recovery', async () => {
  const authHarness = createMetadataAuth('user-a')
  const getHealthySession = authHarness.auth.getSession.bind(authHarness.auth)
  let lookupError: unknown = { message: 'session storage unavailable' }
  let returnSessionWithError = false
  authHarness.auth.getSession = async () => {
    if (lookupError) {
      return {
        data: {
          session: returnSessionWithError
            ? { access_token: 'token-user-a', user: { id: 'user-a' } }
            : null,
        },
        error: lookupError,
      }
    }
    return getHealthySession()
  }

  assert.deepEqual(
    await updateUsernameMetadata(authHarness.auth, 'user-a', {
      username: 'A',
      username_pending: false,
    }),
    { ok: false, reason: 'unavailable' },
  )
  returnSessionWithError = true
  assert.equal(await checkActiveSessionForUser(authHarness.auth, 'user-a'), 'unavailable')
  assert.deepEqual(
    await updateUsernameMetadata(authHarness.auth, 'user-a', {
      username: 'A',
      username_pending: false,
    }),
    { ok: false, reason: 'unavailable' },
  )
  assert.equal(authHarness.updateUserCalls.length, 0)

  lookupError = null
  assert.deepEqual(
    await updateUsernameMetadata(authHarness.auth, 'user-a', {
      username: 'A',
      username_pending: false,
    }),
    { ok: true },
  )
  assert.equal(authHarness.updateUserCalls.length, 1)
})

test('resetForUser logout B preserves A pending; logout A removes only A pending', () => {
  const memory = createMemoryStorage()
  const tabA = new SignUpCoordinator(memory.storage)
  tabA.restorePending({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Name_A',
  })
  const tabB = new SignUpCoordinator(memory.storage)
  tabB.restorePending({
    userId: 'user-b',
    email: 'b@example.com',
    username: 'Name_B',
  })
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-a')))
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-b')))

  // Logout B clears B's memory and B's key only.
  tabB.resetForUser('user-b')
  assert.equal(tabB.hasPendingProfile, false)
  assert.equal(memory.storage.getItem(pendingSignUpStorageKey('user-b')), null)
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-a')))
  assert.equal(
    (JSON.parse(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null') as {
      userId?: string
    }).userId,
    'user-a',
  )
  assert.equal(tabA.reloadFromStorage('user-a')?.username, 'Name_A')

  // Logout A removes A's own persistent record and leaves nothing behind.
  tabA.resetForUser('user-a')
  assert.equal(tabA.hasPendingProfile, false)
  assert.equal(memory.storage.getItem(pendingSignUpStorageKey('user-a')), null)
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)
})

test('resetForUser without a verified userId never deletes persistent pending', () => {
  const memory = createMemoryStorage()
  const coordinator = new SignUpCoordinator(memory.storage)
  coordinator.restorePending({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Name_A',
  })
  const key = pendingSignUpStorageKey('user-a')
  const raw = memory.storage.getItem(key)
  assert.ok(raw)

  coordinator.resetForUser(null)
  assert.equal(coordinator.hasPendingProfile, false)
  assert.equal(memory.storage.getItem(key), raw)
  assert.ok(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY))
})

test('per-user pending isolates A and B records and keeps legacy mirror from overwriting A', () => {
  const memory = createMemoryStorage()
  const tabA = new SignUpCoordinator(memory.storage)
  tabA.restorePending({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Name_A',
  })
  const tabB = new SignUpCoordinator(memory.storage)
  tabB.restorePending({
    userId: 'user-b',
    email: 'b@example.com',
    username: 'Name_B',
  })

  const aRecord = JSON.parse(
    memory.storage.getItem(pendingSignUpStorageKey('user-a')) ?? 'null',
  ) as { username?: string }
  const bRecord = JSON.parse(
    memory.storage.getItem(pendingSignUpStorageKey('user-b')) ?? 'null',
  ) as { username?: string }
  assert.equal(aRecord.username, 'Name_A')
  assert.equal(bRecord.username, 'Name_B')
  assert.equal(
    (JSON.parse(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null') as {
      userId?: string
    }).userId,
    'user-a',
  )
  assert.equal(tabA.reloadFromStorage('user-a')?.username, 'Name_A')
  assert.equal(tabB.reloadFromStorage('user-b')?.username, 'Name_B')

  // Tab for B cannot adopt A's pending, and B's cleanup does not affect A.
  const tabBOnly = new SignUpCoordinator(memory.storage)
  tabBOnly.syncActiveUser('user-b')
  assert.equal(tabBOnly.pendingSignUp?.userId, 'user-b')
  tabBOnly.syncActiveUser('user-a')
  assert.equal(tabBOnly.pendingSignUp?.userId, 'user-a')
  tabBOnly.syncActiveUser('user-b')
  tabBOnly.resetForUser('user-b')
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-a')))
  assert.equal(memory.storage.getItem(pendingSignUpStorageKey('user-b')), null)
  assert.equal(tabA.reloadFromStorage('user-a')?.userId, 'user-a')
})

test('legacy pending migrates only for its verified owner and foreign legacy data is untouched', () => {
  const memory = createMemoryStorage()
  const legacyA = {
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Legacy_A',
  }
  memory.data.set(PENDING_SIGNUP_STORAGE_KEY, JSON.stringify(legacyA))

  // A foreign owner trying to load A must not read, migrate, or delete B's legacy.
  memory.data.set(
    PENDING_SIGNUP_STORAGE_KEY,
    JSON.stringify({ userId: 'user-b', email: 'b@example.com', username: 'Legacy_B' }),
  )
  const coordinator = new SignUpCoordinator(memory.storage)
  assert.equal(coordinator.reloadFromStorage('user-a'), null)
  assert.equal(memory.storage.getItem(pendingSignUpStorageKey('user-a')), null)
  assert.equal(
    (JSON.parse(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null') as {
      userId?: string
    }).userId,
    'user-b',
  )

  // The verified owner migrates to its per-user key and removes only the migrated legacy value.
  const migrated = coordinator.reloadFromStorage('user-b')
  assert.equal(migrated?.userId, 'user-b')
  assert.equal(migrated?.username, 'Legacy_B')
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-b')))
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), null)

  // Valid per-user A data is not removed when the legacy key is corrupt.
  memory.data.set(
    pendingSignUpStorageKey('user-a'),
    JSON.stringify(legacyA),
  )
  memory.data.set(PENDING_SIGNUP_STORAGE_KEY, '{not-json')
  const second = new SignUpCoordinator(memory.storage)
  assert.equal(second.reloadFromStorage('user-a')?.username, 'Legacy_A')
  assert.equal(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY), '{not-json')
  assert.ok(memory.storage.getItem(pendingSignUpStorageKey('user-a')))
  assert.ok(isPendingSignUpStorageKey(pendingSignUpStorageKey('user-a')))
})

test('clearPending clears only matching memory when persistent storage belongs to another user', () => {
  const memory = createMemoryStorage()
  const coordinator = new SignUpCoordinator(memory.storage)
  coordinator.restorePending({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Name_A',
  })

  // Simulate memory/storage desync: storage now holds B's record instead of A's.
  memory.data.delete(pendingSignUpStorageKey('user-a'))
  memory.data.set(
    pendingSignUpStorageKey('user-b'),
    JSON.stringify({ userId: 'user-b', email: 'b@example.com', username: 'Name_B' }),
  )
  memory.data.set(
    PENDING_SIGNUP_STORAGE_KEY,
    JSON.stringify({ userId: 'user-b', email: 'b@example.com', username: 'Name_B' }),
  )

  coordinator.clearPending('user-a')
  assert.equal(coordinator.pendingSignUp, null)
  assert.equal(
    (JSON.parse(memory.storage.getItem(pendingSignUpStorageKey('user-b')) ?? 'null') as {
      userId?: string
    }).userId,
    'user-b',
  )
  assert.equal(
    (JSON.parse(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null') as {
      userId?: string
    }).userId,
    'user-b',
  )
})

test('clearPending does not delete persistent pending when storage read fails', () => {
  const memory = createMemoryStorage()
  let failReads = false
  const flakyStorage: PendingSignUpStorage = {
    getItem: (key) => {
      if (failReads) throw new Error('storage unavailable')
      return memory.storage.getItem(key)
    },
    setItem: (key, value) => memory.storage.setItem(key, value),
    removeItem: (key) => memory.storage.removeItem(key),
    listKeys: () => memory.storage.listKeys?.() ?? [],
  }
  const coordinator = new SignUpCoordinator(flakyStorage)
  coordinator.restorePending({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Name_A',
  })
  const key = pendingSignUpStorageKey('user-a')
  const raw = memory.storage.getItem(key)
  assert.ok(raw)

  failReads = true
  coordinator.clearPending('user-a')
  assert.equal(coordinator.pendingSignUp, null)
  assert.equal(memory.storage.getItem(key), raw)
})

test('syncPendingUsernameOnSignIn surfaces update-failed without PATCH and retries metadata only', async () => {
  const authHarness = createMetadataAuth('user-a')
  const originalUpdateUser = authHarness.auth.updateUser.bind(authHarness.auth)
  let failUpdate = true
  let updateAttempts = 0
  authHarness.auth.updateUser = async (input: { data: SignUpMetadataUpdate }) => {
    updateAttempts += 1
    if (failUpdate) return { data: { user: null }, error: { message: 'metadata failed' } }
    return originalUpdateUser(input)
  }
  let patchCalls = 0
  const syncInput = {
    metadata: { username: 'Old_Name', username_pending: true },
    profileUsername: 'Profile_A',
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile: async () => {
      patchCalls += 1
    },
  }

  const failed = await syncPendingUsernameOnSignIn(syncInput)
  assert.equal(failed.ok, false)
  assert.equal(failed.synced, false)
  assert.equal(failed.profileComplete, true)
  assert.equal(failed.metadataSynced, false)
  assert.equal(failed.metadataError, 'update-failed')
  assert.equal(failed.message, 'auth.errors.profileSaveFailed')
  assert.equal(failed.pendingUsername, 'Profile_A')
  assert.equal(patchCalls, 0)
  assert.equal(updateAttempts, 1)

  failUpdate = false
  const retried = await syncPendingUsernameOnSignIn(syncInput)
  assert.deepEqual(retried, {
    ok: true,
    synced: false,
    profileComplete: true,
    metadataSynced: true,
  })
  assert.equal(patchCalls, 0)
  assert.deepEqual(authHarness.updateUserCalls, [
    { username: 'Profile_A', username_pending: false },
  ])
})

test('syncPendingUsernameOnSignIn reports unavailable on getSession error and recovers', async () => {
  const authHarness = createMetadataAuth('user-a')
  const healthyGetSession = authHarness.auth.getSession.bind(authHarness.auth)
  let lookupError: unknown = { message: 'session lookup failed' }
  authHarness.auth.getSession = async () => {
    if (lookupError) {
      return {
        data: {
          session: { access_token: 'token-user-a', user: { id: 'user-a' } },
        },
        error: lookupError,
      }
    }
    return healthyGetSession()
  }
  let patchCalls = 0
  const syncInput = {
    metadata: { username: 'Old_Name', username_pending: true },
    profileUsername: 'Profile_A',
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile: async () => {
      patchCalls += 1
    },
  }

  const unavailable = await syncPendingUsernameOnSignIn(syncInput)
  assert.equal(unavailable.ok, false)
  assert.equal(unavailable.metadataSynced, false)
  assert.equal(unavailable.metadataError, 'unavailable')
  assert.equal(unavailable.profileComplete, true)
  assert.equal(unavailable.message, 'auth.errors.profileSaveFailed')
  assert.equal(authHarness.updateUserCalls.length, 0)
  assert.equal(patchCalls, 0)

  lookupError = null
  const retried = await syncPendingUsernameOnSignIn(syncInput)
  assert.equal(retried.ok, true)
  assert.equal(retried.metadataSynced, true)
  assert.equal(patchCalls, 0)
  assert.deepEqual(authHarness.updateUserCalls, [
    { username: 'Profile_A', username_pending: false },
  ])
})

test('syncPendingUsernameOnSignIn reports identity-mismatch without writing B metadata', async () => {
  const authHarness = createMetadataAuth('user-b')
  let patchCalls = 0
  const mismatch = await syncPendingUsernameOnSignIn({
    metadata: { username: 'Old_A', username_pending: true },
    profileUsername: 'Profile_A',
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile: async () => {
      patchCalls += 1
    },
  })
  assert.equal(mismatch.ok, false)
  assert.equal(mismatch.profileComplete, true)
  assert.equal(mismatch.metadataSynced, false)
  assert.equal(mismatch.metadataError, 'identity-mismatch')
  assert.equal(mismatch.message, 'auth.errors.identityMismatch')
  assert.equal(authHarness.updateUserCalls.length, 0)
  assert.equal(patchCalls, 0)
})

test('signIn PATCH success with metadata failure retries metadata without a second PATCH', async () => {
  const authHarness = createMetadataAuth('user-a')
  const originalUpdateUser = authHarness.auth.updateUser.bind(authHarness.auth)
  let failUpdate = true
  let updateAttempts = 0
  authHarness.auth.updateUser = async (input: { data: SignUpMetadataUpdate }) => {
    updateAttempts += 1
    if (failUpdate) return { data: { user: null }, error: { message: 'metadata failed' } }
    return originalUpdateUser(input)
  }
  const patchCalls: string[] = []
  const updateProfile = async (payload: { username: string }) => {
    patchCalls.push(payload.username)
  }

  const first = await syncPendingUsernameOnSignIn({
    metadata: { username: 'Fan_2026', username_pending: true },
    profileUsername: null,
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile,
  })
  assert.equal(first.ok, false)
  assert.equal(first.synced, true)
  assert.equal(first.profileComplete, true)
  assert.equal(first.metadataSynced, false)
  assert.equal(first.metadataError, 'update-failed')
  assert.equal(first.message, 'auth.errors.profileSaveFailed')
  assert.equal(first.pendingUsername, 'Fan_2026')
  assert.deepEqual(patchCalls, ['Fan_2026'])
  assert.equal(updateAttempts, 1)

  // Profile now has the username, so retry reconciles metadata without PATCH.
  failUpdate = false
  const retried = await syncPendingUsernameOnSignIn({
    metadata: { username: 'Fan_2026', username_pending: true },
    profileUsername: 'Fan_2026',
    accessToken: 'token-user-a',
    expectedUserId: 'user-a',
    auth: authHarness.auth,
    updateProfile,
  })
  assert.deepEqual(retried, {
    ok: true,
    synced: false,
    profileComplete: true,
    metadataSynced: true,
  })
  assert.deepEqual(patchCalls, ['Fan_2026'])
  assert.deepEqual(authHarness.updateUserCalls, [
    { username: 'Fan_2026', username_pending: false },
  ])
})

test('verifyPendingProfile keeps pending when metadata sync fails and retries without PATCH', async () => {
  const authHarness = createMetadataAuth('user-a')
  const originalUpdateUser = authHarness.auth.updateUser.bind(authHarness.auth)
  let failUpdate = true
  authHarness.auth.updateUser = async (input: { data: SignUpMetadataUpdate }) => {
    if (failUpdate) return { data: { user: null }, error: { message: 'metadata failed' } }
    return originalUpdateUser(input)
  }
  const cleared: string[] = []
  const input = {
    expectedUserId: 'user-a',
    accessToken: 'token-user-a',
    isRequestCurrent: () => true,
    getActiveUserId: () => 'user-a',
    fetchProfile: async () => ({ username: 'Profile_A' }),
    auth: authHarness.auth,
    updateMetadata: updateUsernameMetadata,
    clearPending: (userId: string) => cleared.push(userId),
  }

  const failed = await verifyPendingProfile(input)
  assert.deepEqual(failed, { status: 'error' })
  assert.deepEqual(cleared, [])
  assert.equal(authHarness.updateUserCalls.length, 0)

  failUpdate = false
  const retried = await verifyPendingProfile(input)
  assert.equal(retried.status, 'complete')
  assert.deepEqual(cleared, ['user-a'])
  assert.deepEqual(authHarness.updateUserCalls, [
    { username: 'Profile_A', username_pending: false },
  ])
})

test('rememberPendingProfile rechecks Supabase session after fingerprint and never overwrites B pending', async () => {
  const memory = createMemoryStorage()
  const tabB = new SignUpCoordinator(memory.storage)
  tabB.restorePending({
    userId: 'user-b',
    email: 'b@example.com',
    username: 'Name_B',
  })
  const keyB = pendingSignUpStorageKey('user-b')
  const originalB = memory.storage.getItem(keyB)
  const gate = deferred()
  const coordinator = new SignUpCoordinator(memory.storage, {
    passwordFingerprint: async () => {
      await gate.promise
      return 'fingerprint-a'
    },
  })
  const harness = createHarness()
  harness.setSession({ access_token: 'token-a', user: { id: 'user-a' } })

  // Initial pre-check passes for A.
  assert.equal(await checkActiveSessionForUser(harness.auth, 'user-a'), 'ok')
  const operation = coordinator.rememberPendingProfile({
    userId: 'user-a',
    email: 'a@example.com',
    username: 'Name_A',
    password: 'football2026',
    verifyActiveSession: (ownerId) =>
      checkActiveSessionForUser(harness.auth, ownerId),
  })
  await flushMicrotasks()
  // Session switches to B while the password fingerprint is in flight.
  harness.setSession({ access_token: 'token-b', user: { id: 'user-b' } })
  gate.resolve()

  assert.equal(await operation, null)
  assert.equal(memory.storage.getItem(pendingSignUpStorageKey('user-a')), null)
  assert.equal(memory.storage.getItem(keyB), originalB)
  assert.equal(
    (JSON.parse(memory.storage.getItem(PENDING_SIGNUP_STORAGE_KEY) ?? 'null') as {
      userId?: string
    }).userId,
    'user-b',
  )
  assert.equal(coordinator.pendingSignUp?.userId, 'user-b')
})

test('saveProfileForUser compensates metadata clear on PATCH failure and reports inconsistent when rollback fails', async () => {
  const patchError = new Error('network down')
  const successCalls: string[] = []
  const success = await saveProfileForUser(
    {
      updateProfile: async (payload) => {
        successCalls.push(`patch:${payload.username ?? 'null'}`)
        return { username: payload.username, avatarUrl: payload.avatarUrl }
      },
    },
    {
      userId: 'user-1',
      accessToken: 'token-1',
      payload: { username: null, avatarUrl: null },
      previousUsername: 'OldName',
    },
    () => true,
    {
      syncUsernameMetadata: async (username, expectedUserId) => {
        successCalls.push(`metadata:${username ?? 'null'}:${expectedUserId}`)
        return true
      },
    },
  )
  assert.deepEqual(success, { status: 'applied', username: null, avatarUrl: null })
  assert.deepEqual(successCalls, ['metadata:null:user-1', 'patch:null'])

  const compensatedCalls: string[] = []
  const compensated = await saveProfileForUser(
    {
      updateProfile: async () => {
        compensatedCalls.push('patch:null')
        throw patchError
      },
    },
    {
      userId: 'user-1',
      accessToken: 'token-1',
      payload: { username: null, avatarUrl: null },
      previousUsername: 'OldName',
    },
    () => true,
    {
      syncUsernameMetadata: async (username, expectedUserId) => {
        compensatedCalls.push(`metadata:${username ?? 'null'}:${expectedUserId}`)
        return true
      },
    },
  )
  assert.equal(compensated.status, 'error')
  if (compensated.status === 'error') assert.equal(compensated.error, patchError)
  assert.deepEqual(compensatedCalls, [
    'metadata:null:user-1',
    'patch:null',
    'metadata:OldName:user-1',
  ])

  const failedCompensation = await saveProfileForUser(
    {
      updateProfile: async () => {
        throw patchError
      },
    },
    {
      userId: 'user-1',
      accessToken: 'token-1',
      payload: { username: null, avatarUrl: null },
      previousUsername: 'OldName',
    },
    () => true,
    {
      syncUsernameMetadata: async (username) => username === null,
    },
  )
  assert.equal(failedCompensation.status, 'inconsistent')
  if (failedCompensation.status === 'inconsistent') {
    assert.equal(failedCompensation.error, patchError)
  }
})

test('saveProfileForUser compensation never writes A metadata after switching to B', async () => {
  let metadataSessionUserId = 'user-a'
  let currentUserId = 'user-a'
  const updates: Array<{ sessionUser: string; data: SignUpMetadataUpdate }> = []
  const auth = {
    async getSession() {
      return {
        data: {
          session: {
            access_token: `token-${metadataSessionUserId}`,
            user: { id: metadataSessionUserId },
          },
        },
      }
    },
    async updateUser(input: { data: SignUpMetadataUpdate }) {
      updates.push({ sessionUser: metadataSessionUserId, data: input.data })
      return {
        data: { user: { id: metadataSessionUserId } },
        error: null,
      }
    },
  }
  const patchError = new Error('patch failed')
  const result = await saveProfileForUser(
    {
      updateProfile: async () => {
        throw patchError
      },
    },
    {
      userId: 'user-a',
      accessToken: 'token-user-a',
      payload: { username: null, avatarUrl: null },
      previousUsername: 'OldName_A',
    },
    (ownerId) => currentUserId === ownerId,
    {
      syncUsernameMetadata: async (username, expectedUserId) => {
        if (username !== null) {
          // Account switches A -> B at the start of compensation.
          metadataSessionUserId = 'user-b'
          currentUserId = 'user-b'
        }
        return (
          await updateUsernameMetadata(auth, expectedUserId, {
            username,
            username_pending: false,
          })
        ).ok
      },
    },
  )
  assert.deepEqual(result, { status: 'stale' })
  assert.deepEqual(updates, [
    { sessionUser: 'user-a', data: { username: null, username_pending: false } },
  ])
})
