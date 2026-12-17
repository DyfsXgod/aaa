import assert from 'node:assert/strict'
import test from 'node:test'
import { getAvatarImageSrc, normalizeRemoteProfile } from '../src/lib/profileData.ts'
import { emitProfileUpdated, subscribeToProfileUpdates } from '../src/lib/profileUpdates.ts'

const newAvatar =
  'https://project.supabase.co/storage/v1/object/public/footly-images/avatars/user-a/new.webp'
const oldMetadataAvatar = 'https://old.example/avatar.webp'

test('normalizeRemoteProfile maps backend avatar_url from GET /api/me into avatarUrl', () => {
  const profile = normalizeRemoteProfile({
    user_id: 'user-a',
    userId: 'user-a',
    username: 'Alice',
    avatar_url: newAvatar,
    language: 'ru',
  })

  assert.deepEqual(profile, {
    userId: 'user-a',
    username: 'Alice',
    avatarUrl: newAvatar,
    language: 'ru',
  })
  assert.equal(getAvatarImageSrc(profile.avatarUrl, false), newAvatar)
})

test('profile avatar is the source of truth over legacy Auth metadata', () => {
  const profile = normalizeRemoteProfile({
    user_id: 'user-a',
    username: 'Alice',
    avatar_url: newAvatar,
    language: 'en',
    user_metadata: { avatar_url: oldMetadataAvatar },
  })
  assert.equal(profile.avatarUrl, newAvatar)

  const withoutProfileAvatar = normalizeRemoteProfile({
    user_id: 'user-a',
    username: 'Alice',
    avatar_url: null,
    user_metadata: { avatar_url: oldMetadataAvatar },
  })
  assert.equal(withoutProfileAvatar.avatarUrl, null)
})

test('normalizeRemoteProfile also supports camelCase profile payloads and safe defaults', () => {
  assert.deepEqual(
    normalizeRemoteProfile({
      userId: 'user-b',
      username: 'Bob',
      avatarUrl: 'https://cdn.example/bob.webp',
      language: 'fr',
    }),
    {
      userId: 'user-b',
      username: 'Bob',
      avatarUrl: 'https://cdn.example/bob.webp',
      language: 'fr',
    },
  )
  assert.deepEqual(normalizeRemoteProfile(null), {
    userId: '',
    username: null,
    avatarUrl: null,
    language: null,
  })
})

test('getAvatarImageSrc displays the saved profile avatar and falls back when it fails', () => {
  assert.equal(getAvatarImageSrc(newAvatar, false), newAvatar)
  assert.equal(getAvatarImageSrc(newAvatar, true), null)
  assert.equal(getAvatarImageSrc('', false), null)
  assert.equal(getAvatarImageSrc('not-a-url', false), null)

  // Preview wins while present; failed saved avatar does not hide the preview.
  assert.equal(getAvatarImageSrc(newAvatar, true, 'blob:preview'), 'blob:preview')
  assert.equal(getAvatarImageSrc(null, false, 'blob:preview'), 'blob:preview')
})

test('footly:profile-updated synchronizes AccountPage, TopBar and Sidebar avatars', () => {
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window')
  const previousWindow = (globalThis as { window?: unknown }).window
  const eventTarget = new EventTarget()
  ;(globalThis as { window?: unknown }).window = eventTarget
  try {
    const states = {
      account: '',
      topbar: '',
      sidebar: '',
    }
    const unsubscribes = (
      Object.keys(states) as Array<keyof typeof states>
    ).map((surface) =>
      subscribeToProfileUpdates((update) => {
        if (update.userId !== 'user-a') return
        states[surface] = getAvatarImageSrc(update.avatarUrl, false) ?? ''
      }),
    )

    const patchedProfile = normalizeRemoteProfile({
      user_id: 'user-a',
      username: 'Alice',
      avatar_url: newAvatar,
    })
    emitProfileUpdated({
      userId: 'user-a',
      username: patchedProfile.username,
      avatarUrl: patchedProfile.avatarUrl,
    })

    assert.deepEqual(states, {
      account: newAvatar,
      topbar: newAvatar,
      sidebar: newAvatar,
    })

    // Updates for another account must not overwrite the active user's avatar.
    emitProfileUpdated({
      userId: 'user-b',
      username: 'Bob',
      avatarUrl: 'https://cdn.example/bob.webp',
    })
    assert.deepEqual(states, {
      account: newAvatar,
      topbar: newAvatar,
      sidebar: newAvatar,
    })

    for (const unsubscribe of unsubscribes) unsubscribe()
  } finally {
    if (hadWindow) (globalThis as { window?: unknown }).window = previousWindow
    else delete (globalThis as { window?: unknown }).window
  }
})
