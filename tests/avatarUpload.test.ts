import assert from 'node:assert/strict'
import test from 'node:test'
import { saveProfileForUser } from '../src/api/profileSave.ts'
import {
  AVATAR_MAX_OUTPUT_BYTES,
  AVATAR_MAX_SOURCE_BYTES,
  AVATAR_TARGET_BYTES,
  AvatarUploadError,
  buildAvatarStoragePath,
  computeCenteredAvatarCrop,
  createUniqueAvatarFilename,
  optimizeAvatarImage,
  uploadAndPersistAvatar,
  uploadAvatarForUser,
  validateAvatarFile,
  type AvatarStorageClient,
} from '../src/lib/avatarUpload.ts'

function makeBlob(size: number, type = 'image/webp'): Blob {
  return new Blob([new Uint8Array(size)], { type })
}

function createFakeStorageClient(sessionUserId = 'user-a') {
  let session: { access_token: string; user: { id: string } } | null = {
    access_token: `token-${sessionUserId}`,
    user: { id: sessionUserId },
  }
  let uploadError: unknown = null
  let onUpload: (() => void) | null = null
  let sessionCalls = 0
  const uploads: Array<{
    bucket: string
    path: string
    blob: Blob
    options?: {
      contentType?: string
      upsert?: boolean
      cacheControl?: string
      headers?: Record<string, string>
    }
  }> = []

  const client: AvatarStorageClient = {
    auth: {
      getSession: async () => {
        sessionCalls += 1
        return { data: { session }, error: null }
      },
    },
    storage: {
      from(bucket) {
        return {
          upload: async (path, blob, options) => {
            uploads.push({ bucket, path, blob, options })
            if (uploadError) return { data: null, error: uploadError }
            onUpload?.()
            return { data: { path }, error: null }
          },
          getPublicUrl: (path) => ({
            data: {
              publicUrl: `https://project.supabase.co/storage/v1/object/public/${bucket}/${path}`,
            },
          }),
        }
      },
    },
  }

  return {
    client,
    uploads,
    getSessionCalls: () => sessionCalls,
    setSession(next: { access_token: string; user: { id: string } } | null) {
      session = next
    },
    setOnUpload(next: (() => void) | null) {
      onUpload = next
    },
    setUploadError(error: unknown) {
      uploadError = error
    },
  }
}

test('avatar validation accepts JPG, PNG and WEBP files', () => {
  assert.deepEqual(validateAvatarFile({ type: 'image/jpeg', size: 1024 }), {
    ok: true,
    mimeType: 'image/jpeg',
  })
  assert.deepEqual(validateAvatarFile({ type: 'image/png', size: 2048 }), {
    ok: true,
    mimeType: 'image/png',
  })
  assert.deepEqual(validateAvatarFile({ type: 'image/webp', size: 4096 }), {
    ok: true,
    mimeType: 'image/webp',
  })
  assert.equal(validateAvatarFile({ type: 'image/png', size: AVATAR_MAX_SOURCE_BYTES }).ok, true)
})

test('avatar validation rejects unsupported formats and files over 5 MB', () => {
  for (const type of ['image/gif', 'image/svg+xml', 'image/heic', 'application/pdf', '']) {
    assert.deepEqual(
      validateAvatarFile({ type, size: 1024 }),
      { ok: false, reason: 'unsupported-type' },
      type || '(empty)',
    )
  }
  assert.deepEqual(
    validateAvatarFile({ type: 'image/jpeg', size: AVATAR_MAX_SOURCE_BYTES + 1 }),
    { ok: false, reason: 'source-too-large' },
  )
  assert.deepEqual(validateAvatarFile({ type: 'image/jpeg', size: 0 }), {
    ok: false,
    reason: 'empty',
  })
})

test('centered avatar crop preserves proportions for landscape, portrait and square images', () => {
  assert.deepEqual(computeCenteredAvatarCrop(800, 600), {
    sourceX: 100,
    sourceY: 0,
    sourceSize: 600,
    outputSize: 512,
  })
  assert.deepEqual(computeCenteredAvatarCrop(600, 800), {
    sourceX: 0,
    sourceY: 100,
    sourceSize: 600,
    outputSize: 512,
  })
  assert.deepEqual(computeCenteredAvatarCrop(400, 400), {
    sourceX: 0,
    sourceY: 0,
    sourceSize: 400,
    outputSize: 400,
  })
})

test('avatar optimization compresses an image to a WebP below the target size', async () => {
  let attempts = 0
  const result = await optimizeAvatarImage({
    width: 1024,
    height: 768,
    encode: async (attempt) => {
      attempts += 1
      assert.equal(attempt.width, 512)
      assert.equal(attempt.height, 512)
      assert.equal(attempt.quality, 0.82)
      assert.equal(attempt.sourceX, 128)
      assert.equal(attempt.sourceY, 0)
      assert.equal(attempt.sourceSize, 768)
      return makeBlob(180 * 1024)
    },
  })

  assert.equal(attempts, 1)
  assert.equal(result.width, 512)
  assert.equal(result.height, 512)
  assert.equal(result.quality, 0.82)
  assert.ok(result.blob.size <= AVATAR_TARGET_BYTES)
  assert.ok(result.blob.size <= AVATAR_MAX_OUTPUT_BYTES)
})

test('avatar optimization retries lower quality and resolution when the output is too large', async () => {
  const calls: Array<{ width: number; quality: number }> = []
  const result = await optimizeAvatarImage({
    width: 1024,
    height: 768,
    encode: async (attempt) => {
      calls.push({ width: attempt.width, quality: attempt.quality })
      if (attempt.width === 512) return makeBlob(350 * 1024)
      if (attempt.quality === 0.82) return makeBlob(260 * 1024)
      if (attempt.quality === 0.72) return makeBlob(210 * 1024)
      return makeBlob(150 * 1024)
    },
  })

  assert.equal(calls.length, 8)
  assert.equal(calls[0].width, 512)
  assert.equal(calls[5].width, 384)
  assert.equal(calls[5].quality, 0.82)
  assert.equal(calls[7].quality, 0.62)
  assert.equal(result.width, 384)
  assert.equal(result.height, 384)
  assert.equal(result.quality, 0.62)
  assert.ok(result.blob.size <= AVATAR_TARGET_BYTES)
  assert.ok(result.blob.size <= AVATAR_MAX_OUTPUT_BYTES)
})

test('avatar optimization refuses to return an image above the hard 300 KB limit', async () => {
  let attempts = 0
  await assert.rejects(
    () =>
      optimizeAvatarImage({
        width: 1024,
        height: 1024,
        encode: async () => {
          attempts += 1
          return makeBlob(AVATAR_MAX_OUTPUT_BYTES + 1)
        },
      }),
    (error: unknown) =>
      error instanceof AvatarUploadError && error.code === 'optimized-too-large',
  )
  assert.ok(attempts > 10)
})

test('avatar storage path forces the owner folder and a unique .webp filename', () => {
  assert.equal(
    buildAvatarStoragePath('user-a', 'avatar-123.webp'),
    'avatars/user-a/avatar-123.webp',
  )
  assert.throws(
    () => buildAvatarStoragePath('user-a', '../user-b/avatar.webp'),
    (error: unknown) => error instanceof AvatarUploadError && error.code === 'invalid-path',
  )
  assert.throws(
    () => buildAvatarStoragePath('../user-b', 'avatar.webp'),
    (error: unknown) => error instanceof AvatarUploadError && error.code === 'invalid-path',
  )
  assert.throws(
    () => buildAvatarStoragePath('user-a', 'avatar.jpg'),
    (error: unknown) => error instanceof AvatarUploadError && error.code === 'invalid-path',
  )
})

test('created avatar filenames are unique and use the .webp extension', () => {
  const first = createUniqueAvatarFilename()
  const second = createUniqueAvatarFilename()
  assert.match(first, /^[A-Za-z0-9._-]+\.webp$/)
  assert.match(second, /^[A-Za-z0-9._-]+\.webp$/)
  assert.notEqual(first, second)
})

test('upload refuses the original image and any blob above the 300 KB hard limit', async () => {
  const fake = createFakeStorageClient('user-a')
  const originalPhoto = makeBlob(1024, 'image/jpeg')
  await assert.rejects(
    () =>
      uploadAvatarForUser(fake.client, {
        userId: 'user-a',
        blob: originalPhoto,
        uniqueFilename: 'avatar.webp',
      }),
    (error: unknown) => error instanceof AvatarUploadError && error.code === 'unsupported-type',
  )
  assert.equal(fake.uploads.length, 0)

  const oversizedWebp = makeBlob(AVATAR_MAX_OUTPUT_BYTES + 1, 'image/webp')
  await assert.rejects(
    () =>
      uploadAvatarForUser(fake.client, {
        userId: 'user-a',
        blob: oversizedWebp,
        uniqueFilename: 'avatar.webp',
      }),
    (error: unknown) => error instanceof AvatarUploadError && error.code === 'optimized-too-large',
  )
  assert.equal(fake.uploads.length, 0)
})

test('upload cannot write into another user folder or with another user session', async () => {
  const fake = createFakeStorageClient('user-b')
  const optimized = makeBlob(1024, 'image/webp')
  await assert.rejects(
    () =>
      uploadAvatarForUser(fake.client, {
        userId: 'user-a',
        blob: optimized,
        uniqueFilename: 'unique-avatar.webp',
      }),
    (error: unknown) => error instanceof AvatarUploadError && error.code === 'session-mismatch',
  )
  assert.equal(fake.uploads.length, 0)
})

test('successful upload stores only optimized WebP and saves its URL in the profile', async () => {
  const fake = createFakeStorageClient('user-a')
  const optimized = makeBlob(120 * 1024, 'image/webp')
  const profile = { avatarUrl: 'https://old.example/avatar.webp' }
  const stages: string[] = []
  const savedUrls: string[] = []
  const savedTokens: string[] = []

  const result = await uploadAndPersistAvatar({
    client: fake.client,
    userId: 'user-a',
    blob: optimized,
    uniqueFilename: 'unique-avatar-123.webp',
    onStage: (stage) => stages.push(stage),
    isCurrentUser: () => true,
    saveProfile: async (url, accessToken) => {
      savedUrls.push(url)
      savedTokens.push(accessToken)
      profile.avatarUrl = url
      return true
    },
  })

  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.publicUrl, profile.avatarUrl)
    assert.match(result.publicUrl, /avatars\/user-a\/unique-avatar-123\.webp$/)
  }
  assert.deepEqual(stages, ['uploading', 'saving'])
  assert.deepEqual(savedUrls, [
    'https://project.supabase.co/storage/v1/object/public/footly-images/avatars/user-a/unique-avatar-123.webp',
  ])
  assert.deepEqual(savedTokens, ['token-user-a'])
  assert.equal(fake.getSessionCalls(), 2)
  assert.equal(fake.uploads.length, 1)
  assert.equal(fake.uploads[0].bucket, 'footly-images')
  assert.equal(fake.uploads[0].path, 'avatars/user-a/unique-avatar-123.webp')
  assert.equal(fake.uploads[0].blob, optimized)
  assert.equal(fake.uploads[0].options?.contentType, 'image/webp')
  assert.equal(fake.uploads[0].options?.upsert, false)
  assert.equal(fake.uploads[0].options?.headers?.Authorization, 'Bearer token-user-a')
})

test('resolves a fresh access token immediately before saving the profile', async () => {
  const fake = createFakeStorageClient('user-a')
  const optimized = makeBlob(120 * 1024, 'image/webp')
  const savedTokens: string[] = []
  fake.setOnUpload(() => {
    fake.setSession({ access_token: 'token-user-a-refreshed', user: { id: 'user-a' } })
  })

  const result = await uploadAndPersistAvatar({
    client: fake.client,
    userId: 'user-a',
    blob: optimized,
    uniqueFilename: 'fresh-avatar.webp',
    isCurrentUser: () => true,
    saveProfile: async (_url, accessToken) => {
      savedTokens.push(accessToken)
      return true
    },
  })

  assert.equal(result.ok, true)
  assert.deepEqual(savedTokens, ['token-user-a-refreshed'])
  assert.equal(fake.getSessionCalls(), 2)
  assert.equal(fake.uploads[0].options?.headers?.Authorization, 'Bearer token-user-a')
})

test('missing session after upload fails at profile stage and keeps the old avatar', async () => {
  const fake = createFakeStorageClient('user-a')
  const optimized = makeBlob(120 * 1024, 'image/webp')
  const profile = { avatarUrl: 'https://old.example/avatar.webp' }
  let saveCalls = 0
  fake.setOnUpload(() => fake.setSession(null))

  const result = await uploadAndPersistAvatar({
    client: fake.client,
    userId: 'user-a',
    blob: optimized,
    uniqueFilename: 'missing-session.webp',
    isCurrentUser: () => true,
    saveProfile: async (url) => {
      saveCalls += 1
      profile.avatarUrl = url
      return true
    },
  })

  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.equal(result.stage, 'profile')
    assert.equal(result.error.code, 'session-mismatch')
  }
  assert.equal(saveCalls, 0)
  assert.equal(profile.avatarUrl, 'https://old.example/avatar.webp')
  assert.equal(fake.uploads.length, 1)
})

test('changed user session before profile save is rejected without a PATCH', async () => {
  const fake = createFakeStorageClient('user-a')
  const optimized = makeBlob(120 * 1024, 'image/webp')
  let saveCalls = 0
  fake.setOnUpload(() => {
    fake.setSession({ access_token: 'token-user-b', user: { id: 'user-b' } })
  })

  const result = await uploadAndPersistAvatar({
    client: fake.client,
    userId: 'user-a',
    blob: optimized,
    uniqueFilename: 'changed-user.webp',
    isCurrentUser: () => true,
    saveProfile: async () => {
      saveCalls += 1
      return true
    },
  })

  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.equal(result.stage, 'profile')
    assert.equal(result.error.code, 'session-mismatch')
  }
  assert.equal(saveCalls, 0)
  assert.equal(fake.uploads.length, 1)
})

test('failed profile PATCH after successful Storage upload keeps the old avatar', async () => {
  const fake = createFakeStorageClient('user-a')
  const optimized = makeBlob(120 * 1024, 'image/webp')
  const profile = { avatarUrl: 'https://old.example/avatar.webp' }
  const savedTokens: string[] = []

  const result = await uploadAndPersistAvatar({
    client: fake.client,
    userId: 'user-a',
    blob: optimized,
    uniqueFilename: 'patch-fails.webp',
    isCurrentUser: () => true,
    saveProfile: async (_url, accessToken) => {
      savedTokens.push(accessToken)
      return false
    },
  })

  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.equal(result.stage, 'profile')
    assert.equal(result.error.code, 'profile-save-failed')
  }
  assert.deepEqual(savedTokens, ['token-user-a'])
  assert.equal(profile.avatarUrl, 'https://old.example/avatar.webp')
  assert.equal(fake.uploads.length, 1)
})

test('fresh avatar access token and avatar_url reach the profile PATCH request', async () => {
  const fake = createFakeStorageClient('user-a')
  const optimized = makeBlob(120 * 1024, 'image/webp')
  const calls: Array<{
    avatarUrl: string | null
    username: string | null
    accessToken: string
  }> = []
  fake.setOnUpload(() => {
    fake.setSession({ access_token: 'token-a-patch', user: { id: 'user-a' } })
  })

  const result = await uploadAndPersistAvatar({
    client: fake.client,
    userId: 'user-a',
    blob: optimized,
    uniqueFilename: 'patch-avatar.webp',
    isCurrentUser: () => true,
    saveProfile: async (publicUrl, accessToken) => {
      const outcome = await saveProfileForUser(
        {
          updateProfile: async (payload, options) => {
            calls.push({ ...payload, accessToken: options.accessToken })
            return { username: payload.username, avatarUrl: payload.avatarUrl }
          },
        },
        {
          userId: 'user-a',
          accessToken,
          payload: { username: 'Alice', avatarUrl: publicUrl },
          previousUsername: 'Alice',
        },
        () => true,
      )
      return outcome.status === 'applied'
    },
  })

  assert.equal(result.ok, true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].username, 'Alice')
  assert.equal(calls[0].accessToken, 'token-a-patch')
  assert.match(calls[0].avatarUrl ?? '', /avatars\/user-a\/patch-avatar\.webp$/)
})

test('failed avatar upload keeps the existing profile avatar unchanged', async () => {
  const fake = createFakeStorageClient('user-a')
  fake.setUploadError(new Error('storage unavailable'))
  const optimized = makeBlob(120 * 1024, 'image/webp')
  const profile = { avatarUrl: 'https://old.example/avatar.webp' }
  let saveCalls = 0

  const result = await uploadAndPersistAvatar({
    client: fake.client,
    userId: 'user-a',
    blob: optimized,
    uniqueFilename: 'new-avatar.webp',
    isCurrentUser: () => true,
    saveProfile: async (url) => {
      saveCalls += 1
      profile.avatarUrl = url
      return true
    },
  })

  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.equal(result.stage, 'upload')
    assert.equal(result.error.code, 'upload-failed')
  }
  assert.equal(profile.avatarUrl, 'https://old.example/avatar.webp')
  assert.equal(saveCalls, 0)
})
