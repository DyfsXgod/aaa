import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getAvatarPresentation,
  getProfileDisplay,
} from '../src/lib/profileData.ts'
import type { RemoteProfile } from '../src/lib/profileData.ts'
import {
  createProfileStore,
  ProfileLoadError,
  type ProfileSnapshot,
} from '../src/lib/profileStore.ts'

const newAvatar =
  'https://project.supabase.co/storage/v1/object/public/footly-images/avatars/user-a/new.webp'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('initial profile loading never displays email or metadata as nickname', () => {
  const loading: ProfileSnapshot = { status: 'loading', profile: null }
  const display = getProfileDisplay({
    userId: 'user-a',
    authLoading: false,
    profileState: loading,
    metadataName: 'Legacy Metadata Name',
    email: 'alice@example.com',
    fallbackName: 'User',
  })

  assert.equal(display.phase, 'loading')
  assert.equal(display.showSkeleton, true)
  assert.equal(display.displayName, '')
  assert.equal(display.email, null)
  assert.equal(display.avatarUrl, null)
  assert.equal(display.displayName.includes('@'), false)

  const authLoading = getProfileDisplay({
    userId: 'user-a',
    authLoading: true,
    profileState: {
      status: 'ready',
      profile: {
        userId: 'user-a',
        username: 'Previous User',
        avatarUrl: newAvatar,
        language: 'en',
      },
    },
    metadataName: 'Legacy Metadata Name',
    email: 'alice@example.com',
  })
  assert.equal(authLoading.phase, 'auth-loading')
  assert.equal(authLoading.showSkeleton, true)
  assert.equal(authLoading.displayName, '')
  assert.equal(authLoading.avatarUrl, null)
  assert.equal(authLoading.email, null)

  const previousAccount = getProfileDisplay({
    userId: 'user-b',
    authLoading: false,
    profileState: {
      status: 'ready',
      profile: {
        userId: 'user-a',
        username: 'Previous User',
        avatarUrl: newAvatar,
        language: 'en',
      },
    },
    metadataName: 'Legacy Metadata Name',
    email: 'bob@example.com',
  })
  assert.equal(previousAccount.phase, 'loading')
  assert.equal(previousAccount.showSkeleton, true)
  assert.equal(previousAccount.displayName, '')
  assert.equal(previousAccount.avatarUrl, null)
  assert.equal(previousAccount.email, null)
})

test('no initials/default avatar is rendered before the profile loads', () => {
  const loading = getProfileDisplay({
    userId: 'user-a',
    authLoading: false,
    profileState: { status: 'loading', profile: null },
    email: 'alice@example.com',
  })
  assert.deepEqual(getAvatarPresentation(loading, false), {
    kind: 'skeleton',
    src: null,
  })
  assert.notEqual(getAvatarPresentation(loading, false).kind, 'initials')

  const readyWithAvatar = getProfileDisplay({
    userId: 'user-a',
    authLoading: false,
    profileState: {
      status: 'ready',
      profile: {
        userId: 'user-a',
        username: 'Alice',
        avatarUrl: newAvatar,
        language: 'en',
      },
    },
    email: 'alice@example.com',
  })
  assert.deepEqual(getAvatarPresentation(readyWithAvatar, false), {
    kind: 'image',
    src: newAvatar,
  })
})

test('nickname and avatar become visible together after GET /api/me resolves', async () => {
  const store = createProfileStore()
  const request = deferred<RemoteProfile>()
  let calls = 0
  const loader = () => {
    calls += 1
    return request.promise
  }

  const displayNow = () =>
    getProfileDisplay({
      userId: 'user-a',
      authLoading: false,
      profileState: store.getSnapshot('user-a'),
      metadataName: 'Legacy Metadata Name',
      email: 'alice@example.com',
      fallbackName: 'User',
    })

  const before = displayNow()
  assert.equal(before.phase, 'loading')
  assert.equal(before.showSkeleton, true)
  assert.equal(getAvatarPresentation(before, false).kind, 'skeleton')

  const readySnapshots: ProfileSnapshot[] = []
  store.subscribe(() => {
    const snapshot = store.getSnapshot('user-a')
    if (snapshot.status === 'ready') readySnapshots.push(snapshot)
  })

  const loadingPromise = store.ensureProfile('user-a', loader)
  assert.equal(displayNow().phase, 'loading')

  request.resolve({
    userId: 'user-a',
    username: 'Alice',
    avatarUrl: newAvatar,
    language: 'ru',
  })
  const resolved = await loadingPromise
  assert.equal(resolved?.username, 'Alice')
  assert.equal(calls, 1)

  const after = displayNow()
  assert.equal(after.phase, 'ready')
  assert.equal(after.showSkeleton, false)
  assert.equal(after.displayName, 'Alice')
  assert.equal(after.avatarUrl, newAvatar)
  assert.deepEqual(getAvatarPresentation(after, false), {
    kind: 'image',
    src: newAvatar,
  })
  assert.equal(readySnapshots.length, 1)
  const snapshot = readySnapshots[0]
  assert.equal(snapshot.status, 'ready')
  if (snapshot.status === 'ready') {
    assert.equal(snapshot.profile.username, 'Alice')
    assert.equal(snapshot.profile.avatarUrl, newAvatar)
  }
})

test('profile /api/me remains the source of truth over Auth metadata', async () => {
  const store = createProfileStore()
  await store.ensureProfile('user-a', async () => ({
    userId: 'user-a',
    username: 'Profile Alice',
    avatarUrl: newAvatar,
    language: 'en',
  }))

  const display = getProfileDisplay({
    userId: 'user-a',
    authLoading: false,
    profileState: store.getSnapshot('user-a'),
    metadataName: 'Old Metadata Alice',
    email: 'old-alice@example.com',
    fallbackName: 'User',
  })
  assert.equal(display.phase, 'ready')
  assert.equal(display.displayName, 'Profile Alice')
  assert.equal(display.avatarUrl, newAvatar)
  assert.deepEqual(getAvatarPresentation(display, false), {
    kind: 'image',
    src: newAvatar,
  })

  // Even when the profile has no username, Auth metadata is not resurrected.
  const withoutUsername = getProfileDisplay({
    userId: 'user-a',
    authLoading: false,
    profileState: {
      status: 'ready',
      profile: {
        userId: 'user-a',
        username: null,
        avatarUrl: null,
        language: 'en',
      },
    },
    metadataName: 'Old Metadata Alice',
    email: 'alice@example.com',
    fallbackName: 'User',
  })
  assert.equal(withoutUsername.phase, 'ready')
  assert.equal(withoutUsername.displayName, 'alice')
  assert.equal(withoutUsername.avatarUrl, null)
  assert.deepEqual(getAvatarPresentation(withoutUsername, false), {
    kind: 'initials',
    src: null,
  })
})

test('guest state keeps the existing guest UI without profile skeleton', () => {
  const guest = getProfileDisplay({
    userId: null,
    authLoading: false,
    profileState: { status: 'idle', profile: null },
    metadataName: 'Guest Metadata',
    email: 'guest@example.com',
  })

  assert.equal(guest.phase, 'guest')
  assert.equal(guest.showSkeleton, false)
  assert.equal(guest.displayName, '')
  assert.equal(guest.avatarUrl, null)
  assert.equal(guest.email, null)
  assert.deepEqual(getAvatarPresentation(guest, false), {
    kind: 'none',
    src: null,
  })
})

test('sign-out clears the cached profile and ignores stale in-flight loads', async () => {
  const store = createProfileStore()
  await store.ensureProfile('user-a', async () => ({
    userId: 'user-a',
    username: 'Alice',
    avatarUrl: newAvatar,
    language: 'en',
  }))
  assert.equal(store.getSnapshot('user-a').status, 'ready')

  store.clear()
  assert.deepEqual(store.getSnapshot(null), { status: 'idle', profile: null })
  const cleared = store.getSnapshot('user-a')
  assert.notEqual(cleared.status, 'ready')
  assert.equal(cleared.profile, null)

  const staleRequest = deferred<RemoteProfile>()
  const stalePromise = store.ensureProfile('user-b', () => staleRequest.promise)
  store.clear()
  staleRequest.resolve({
    userId: 'user-b',
    username: 'Bob',
    avatarUrl: 'https://cdn.example/bob.webp',
    language: 'en',
  })
  assert.equal(await stalePromise, null)
  const afterStale = store.getSnapshot('user-b')
  assert.notEqual(afterStale.status, 'ready')
  assert.equal(afterStale.profile, null)
})

test('/api/me failure falls back after error without infinite loading or retry loop', async () => {
  const store = createProfileStore()
  let calls = 0
  await store.ensureProfile('user-a', async () => {
    calls += 1
    throw new ProfileLoadError('load')
  })

  const snapshot = store.getSnapshot('user-a')
  assert.equal(snapshot.status, 'error')
  if (snapshot.status === 'error') {
    assert.equal(snapshot.reason, 'load')
  }

  const fallback = getProfileDisplay({
    userId: 'user-a',
    authLoading: false,
    profileState: snapshot,
    metadataName: 'Legacy Metadata Name',
    email: 'alice@example.com',
    fallbackName: 'User',
  })
  assert.equal(fallback.phase, 'error')
  assert.equal(fallback.showSkeleton, false)
  assert.equal(fallback.displayName, 'Legacy Metadata Name')
  assert.equal(fallback.avatarUrl, null)
  assert.deepEqual(getAvatarPresentation(fallback, false), {
    kind: 'initials',
    src: null,
  })

  // A cached error must not cause repeated automatic requests.
  const retry = await store.ensureProfile('user-a', async () => {
    calls += 1
    return {
      userId: 'user-a',
      username: 'Alice',
      avatarUrl: newAvatar,
      language: 'en',
    }
  })
  assert.equal(retry, null)
  assert.equal(calls, 1)
})

test('navigation reuses the cached profile without a second request or flicker', async () => {
  const store = createProfileStore()
  let calls = 0
  const loader = async (): Promise<RemoteProfile> => {
    calls += 1
    return {
      userId: 'user-a',
      username: 'Alice',
      avatarUrl: newAvatar,
      language: 'en',
    }
  }

  await store.ensureProfile('user-a', loader)
  const firstSnapshot = store.getSnapshot('user-a')
  let emitted = 0
  const unsubscribe = store.subscribe(() => {
    emitted += 1
  })
  const cached = await store.ensureProfile('user-a', loader)

  assert.equal(calls, 1)
  assert.equal(emitted, 0)
  assert.equal(cached?.username, 'Alice')
  assert.equal(store.getSnapshot('user-a'), firstSnapshot)

  const display = getProfileDisplay({
    userId: 'user-a',
    authLoading: false,
    profileState: store.getSnapshot('user-a'),
    email: 'alice@example.com',
  })
  assert.equal(display.phase, 'ready')
  assert.equal(display.showSkeleton, false)
  assert.equal(display.displayName, 'Alice')
  unsubscribe()
})

test('profile-updated events refresh the shared cache for all surfaces', async () => {
  const store = createProfileStore()
  await store.ensureProfile('user-a', async () => ({
    userId: 'user-a',
    username: 'Alice',
    avatarUrl: null,
    language: 'ru',
  }))

  const updates: Array<string> = []
  store.subscribe(() => {
    const snapshot = store.getSnapshot('user-a')
    if (snapshot.status === 'ready') {
      updates.push(`${snapshot.profile.username}:${snapshot.profile.avatarUrl}`)
    }
  })

  store.applyProfileUpdate({
    userId: 'user-a',
    username: 'Alice',
    avatarUrl: newAvatar,
  })
  const updated = store.getSnapshot('user-a')
  assert.equal(updated.status, 'ready')
  if (updated.status === 'ready') {
    assert.equal(updated.profile.avatarUrl, newAvatar)
    assert.equal(updated.profile.language, 'ru')
  }
  assert.equal(updates.length, 1)

  store.applyProfileUpdate({
    userId: 'user-a',
    username: 'Alice',
    avatarUrl: newAvatar,
  })
  assert.equal(updates.length, 1)
})
