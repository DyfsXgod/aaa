export const AVATAR_BUCKET = 'footly-images'
export const AVATAR_FOLDER = 'avatars'
export const AVATAR_MAX_SOURCE_BYTES = 5 * 1024 * 1024
export const AVATAR_MAX_DIMENSION = 512
export const AVATAR_TARGET_BYTES = 200 * 1024
export const AVATAR_MAX_OUTPUT_BYTES = 300 * 1024
export const AVATAR_INITIAL_QUALITY = 0.82
export const AVATAR_ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const AVATAR_ACCEPT_VALUE = AVATAR_ACCEPTED_MIME_TYPES.join(',')

export type AvatarMimeType = (typeof AVATAR_ACCEPTED_MIME_TYPES)[number]

export type AvatarValidationReason = 'empty' | 'unsupported-type' | 'source-too-large'

export type AvatarValidationResult =
  | { ok: true; mimeType: AvatarMimeType }
  | { ok: false; reason: AvatarValidationReason }

export type AvatarUploadErrorCode =
  | 'empty'
  | 'unsupported-type'
  | 'source-too-large'
  | 'decode-failed'
  | 'encode-failed'
  | 'canvas-unavailable'
  | 'optimized-too-large'
  | 'invalid-path'
  | 'session-mismatch'
  | 'upload-failed'
  | 'profile-save-failed'

export class AvatarUploadError extends Error {
  code: AvatarUploadErrorCode

  constructor(code: AvatarUploadErrorCode, cause?: unknown) {
    super(code)
    this.name = 'AvatarUploadError'
    this.code = code
    if (cause !== undefined) this.cause = cause
  }
}

export interface AvatarSourceFile {
  type: string
  size: number
}

/**
 * Validates MIME type and size before the browser ever decodes or uploads the
 * selected file. The original file is never sent to Storage.
 */
export function validateAvatarFile(file: AvatarSourceFile): AvatarValidationResult {
  if (!file || !Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, reason: 'empty' }
  }
  const mimeType = String(file.type || '').trim().toLowerCase()
  if (!AVATAR_ACCEPTED_MIME_TYPES.includes(mimeType as AvatarMimeType)) {
    return { ok: false, reason: 'unsupported-type' }
  }
  if (file.size > AVATAR_MAX_SOURCE_BYTES) {
    return { ok: false, reason: 'source-too-large' }
  }
  return { ok: true, mimeType: mimeType as AvatarMimeType }
}

export interface AvatarCrop {
  sourceX: number
  sourceY: number
  sourceSize: number
  outputSize: number
}

/**
 * Calculates a centered square crop from the original image without stretching.
 * Output is capped at AVATAR_MAX_DIMENSION and never upscaled.
 */
export function computeCenteredAvatarCrop(
  width: number,
  height: number,
  maxSize = AVATAR_MAX_DIMENSION,
): AvatarCrop {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new AvatarUploadError('decode-failed')
  }
  const sourceSize = Math.min(width, height)
  const sourceX = Math.floor((width - sourceSize) / 2)
  const sourceY = Math.floor((height - sourceSize) / 2)
  const outputSize = Math.max(1, Math.min(Math.floor(maxSize), Math.floor(sourceSize)))
  return { sourceX, sourceY, sourceSize, outputSize }
}

export interface AvatarEncodeAttempt extends AvatarCrop {
  width: number
  height: number
  quality: number
}

export interface OptimizeAvatarImageInput {
  width: number
  height: number
  encode: (attempt: AvatarEncodeAttempt) => Promise<Blob | null>
}

export interface OptimizedAvatar {
  blob: Blob
  width: number
  height: number
  quality: number
  attempts: number
  sourceWidth: number
  sourceHeight: number
}

const AVATAR_QUALITY_STEPS = [AVATAR_INITIAL_QUALITY, 0.72, 0.62, 0.52, 0.42]
const AVATAR_SIZE_STEPS = [AVATAR_MAX_DIMENSION, 384, 320, 256, 192, 128, 96, 64]

/**
 * Produces a WebP blob within AVATAR_MAX_OUTPUT_BYTES. It first targets
 * AVATAR_TARGET_BYTES at the initial quality, then lowers quality and
 * resolution as needed. It fails closed if no attempt is within the hard cap.
 */
export async function optimizeAvatarImage(
  input: OptimizeAvatarImageInput,
): Promise<OptimizedAvatar> {
  const crop = computeCenteredAvatarCrop(input.width, input.height)
  const sizes: number[] = []
  for (const candidate of AVATAR_SIZE_STEPS) {
    if (candidate <= crop.outputSize && !sizes.includes(candidate)) sizes.push(candidate)
  }
  if (sizes.length === 0) sizes.push(crop.outputSize)

  let attempts = 0
  let best: OptimizedAvatar | null = null

  for (const size of sizes) {
    for (const quality of AVATAR_QUALITY_STEPS) {
      attempts += 1
      const blob = await input.encode({
        ...crop,
        width: size,
        height: size,
        quality,
      })
      if (!blob) throw new AvatarUploadError('encode-failed')
      if (blob.size > AVATAR_MAX_OUTPUT_BYTES) continue

      const candidate: OptimizedAvatar = {
        blob,
        width: size,
        height: size,
        quality,
        attempts,
        sourceWidth: input.width,
        sourceHeight: input.height,
      }
      if (!best || blob.size < best.blob.size) best = candidate
      if (blob.size <= AVATAR_TARGET_BYTES) return candidate
    }
  }

  if (best) return best
  throw new AvatarUploadError('optimized-too-large')
}

interface DecodedAvatarImage {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

async function decodeAvatarImage(file: Blob): Promise<DecodedAvatarImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      }
    } catch {
      // Fall through to <img> decoding; some browsers lack imageOrientation.
    }
  }

  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new AvatarUploadError('decode-failed')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.decoding = 'async'
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('decode-failed'))
      element.src = url
    })
    const width = image.naturalWidth || image.width
    const height = image.naturalHeight || image.height
    if (!width || !height) throw new Error('decode-failed')
    return {
      source: image,
      width,
      height,
      close: () => URL.revokeObjectURL(url),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    if (error instanceof AvatarUploadError) throw error
    throw new AvatarUploadError('decode-failed', error)
  }
}

async function encodeAvatarCanvas(
  source: CanvasImageSource,
  attempt: AvatarEncodeAttempt,
): Promise<Blob | null> {
  if (typeof document === 'undefined') throw new AvatarUploadError('canvas-unavailable')
  const canvas = document.createElement('canvas')
  canvas.width = attempt.width
  canvas.height = attempt.height
  const context = canvas.getContext('2d')
  if (!context) throw new AvatarUploadError('canvas-unavailable')

  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  // Keep the canvas transparent so PNG alpha survives the WebP conversion.
  context.clearRect(0, 0, attempt.width, attempt.height)
  context.drawImage(
    source,
    attempt.sourceX,
    attempt.sourceY,
    attempt.sourceSize,
    attempt.sourceSize,
    0,
    0,
    attempt.width,
    attempt.height,
  )
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/webp', attempt.quality)
  })
}

/**
 * Decodes, center-crops, resizes and converts a user-selected image entirely in
 * the browser. Only the optimized WebP blob is returned for preview/upload.
 */
export async function optimizeAvatarFile(file: Blob): Promise<OptimizedAvatar> {
  const validation = validateAvatarFile({
    type: file.type,
    size: file.size,
  })
  if (!validation.ok) throw new AvatarUploadError(validation.reason)

  const decoded = await decodeAvatarImage(file)
  try {
    return await optimizeAvatarImage({
      width: decoded.width,
      height: decoded.height,
      encode: (attempt) => encodeAvatarCanvas(decoded.source, attempt),
    })
  } finally {
    decoded.close()
  }
}

function assertOptimizedAvatarBlob(blob: Blob): void {
  if (!blob || blob.size <= 0) throw new AvatarUploadError('empty')
  if (blob.size > AVATAR_MAX_OUTPUT_BYTES) throw new AvatarUploadError('optimized-too-large')
  const type = String(blob.type || '').trim().toLowerCase()
  if (type !== 'image/webp') throw new AvatarUploadError('unsupported-type')
}

export function buildAvatarStoragePath(userId: string, uniqueFilename: string): string {
  const owner = String(userId || '').trim()
  const filename = String(uniqueFilename || '').trim()
  if (
    !owner ||
    owner === '.' ||
    owner === '..' ||
    owner.includes('..') ||
    /[/\\?#%]/.test(owner)
  ) {
    throw new AvatarUploadError('invalid-path')
  }
  if (
    !filename ||
    filename.includes('..') ||
    /[/\\?#%]/.test(filename) ||
    !/^[A-Za-z0-9._-]+\.webp$/i.test(filename)
  ) {
    throw new AvatarUploadError('invalid-path')
  }
  return `${AVATAR_FOLDER}/${owner}/${filename}`
}

export function createUniqueAvatarFilename(): string {
  const randomPart =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
  return `${Date.now()}-${randomPart}.webp`
}

export interface AvatarStorageClient {
  auth: {
    getSession(): Promise<{
      data: { session: { access_token: string; user: { id: string } } | null }
      error?: unknown
    }>
  }
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        body: Blob,
        options?: {
          contentType?: string
          upsert?: boolean
          cacheControl?: string
          headers?: Record<string, string>
        },
      ): Promise<{ data: unknown; error: unknown }>
      getPublicUrl(path: string): { data: { publicUrl: string } }
    }
  }
}

async function resolveAvatarAccessToken(
  client: AvatarStorageClient | null,
  expectedUserId: string,
): Promise<string> {
  if (!client || !expectedUserId) throw new AvatarUploadError('session-mismatch')
  let result: Awaited<ReturnType<AvatarStorageClient['auth']['getSession']>>
  try {
    result = await client.auth.getSession()
  } catch (error) {
    throw new AvatarUploadError('session-mismatch', error)
  }
  if (result.error) throw new AvatarUploadError('session-mismatch', result.error)
  const session = result.data?.session ?? null
  const token = session?.access_token?.trim()
  if (!token || session?.user?.id !== expectedUserId) {
    throw new AvatarUploadError('session-mismatch')
  }
  return token
}

export interface UploadAvatarInput {
  userId: string
  blob: Blob
  uniqueFilename?: string
}

export interface UploadedAvatar {
  publicUrl: string
  path: string
  blob: Blob
}

export async function uploadAvatarForUser(
  client: AvatarStorageClient | null,
  input: UploadAvatarInput,
): Promise<UploadedAvatar> {
  // This is the final hard gate: never upload the original image or an
  // oversized/incorrectly encoded blob.
  assertOptimizedAvatarBlob(input.blob)

  const filename = input.uniqueFilename ?? createUniqueAvatarFilename()
  const path = buildAvatarStoragePath(input.userId, filename)
  const accessToken = await resolveAvatarAccessToken(client, input.userId)
  const bucket = client!.storage.from(AVATAR_BUCKET)

  const { error } = await bucket.upload(path, input.blob, {
    contentType: 'image/webp',
    upsert: false,
    cacheControl: '31536000',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (error) throw new AvatarUploadError('upload-failed', error)

  const publicUrl = bucket.getPublicUrl(path).data?.publicUrl?.trim()
  if (!publicUrl || !/^https:\/\//i.test(publicUrl)) {
    throw new AvatarUploadError('upload-failed')
  }
  return { publicUrl, path, blob: input.blob }
}

export interface UploadAndPersistAvatarInput {
  client: AvatarStorageClient | null
  userId: string
  blob: Blob
  uniqueFilename?: string
  saveProfile: (publicUrl: string, accessToken: string) => Promise<boolean>
  isCurrentUser?: () => boolean
  onStage?: (stage: 'uploading' | 'saving') => void
}

export type UploadAndPersistAvatarResult =
  | { ok: true; publicUrl: string }
  | {
      ok: false
      stage: 'upload' | 'profile'
      error: AvatarUploadError
    }

export async function uploadAndPersistAvatar(
  input: UploadAndPersistAvatarInput,
): Promise<UploadAndPersistAvatarResult> {
  if (input.isCurrentUser && !input.isCurrentUser()) {
    return { ok: false, stage: 'upload', error: new AvatarUploadError('session-mismatch') }
  }
  input.onStage?.('uploading')

  let uploaded: UploadedAvatar
  try {
    uploaded = await uploadAvatarForUser(input.client, {
      userId: input.userId,
      blob: input.blob,
      uniqueFilename: input.uniqueFilename,
    })
  } catch (error) {
    return {
      ok: false,
      stage: 'upload',
      error:
        error instanceof AvatarUploadError
          ? error
          : new AvatarUploadError('upload-failed', error),
    }
  }

  if (input.isCurrentUser && !input.isCurrentUser()) {
    return { ok: false, stage: 'profile', error: new AvatarUploadError('session-mismatch') }
  }

  // Resolve the session again immediately before the profile PATCH. The token
  // used for Storage upload may be stale by now, and the PATCH must carry a
  // fresh token for the same expected user.
  let saveAccessToken: string
  try {
    saveAccessToken = await resolveAvatarAccessToken(input.client, input.userId)
  } catch (error) {
    return {
      ok: false,
      stage: 'profile',
      error:
        error instanceof AvatarUploadError
          ? error
          : new AvatarUploadError('session-mismatch', error),
    }
  }

  if (input.isCurrentUser && !input.isCurrentUser()) {
    return { ok: false, stage: 'profile', error: new AvatarUploadError('session-mismatch') }
  }

  input.onStage?.('saving')
  try {
    const saved = await input.saveProfile(uploaded.publicUrl, saveAccessToken)
    if (!saved) {
      return {
        ok: false,
        stage: 'profile',
        error: new AvatarUploadError('profile-save-failed'),
      }
    }
    return { ok: true, publicUrl: uploaded.publicUrl }
  } catch (error) {
    return {
      ok: false,
      stage: 'profile',
      error:
        error instanceof AvatarUploadError
          ? error
          : new AvatarUploadError('profile-save-failed', error),
    }
  }
}

export function avatarValidationErrorMessageKey(reason: AvatarValidationReason): string {
  if (reason === 'unsupported-type') return 'account.avatarUnsupportedFormat'
  if (reason === 'source-too-large') return 'account.avatarFileTooLarge'
  return 'account.avatarUnsupportedFormat'
}

export function avatarErrorMessageKey(error: unknown): string {
  const code = error instanceof AvatarUploadError ? error.code : 'upload-failed'
  switch (code) {
    case 'unsupported-type':
    case 'empty':
      return 'account.avatarUnsupportedFormat'
    case 'source-too-large':
      return 'account.avatarFileTooLarge'
    case 'decode-failed':
      return 'account.avatarDecodeFailed'
    case 'encode-failed':
    case 'canvas-unavailable':
      return 'account.avatarOptimizeFailed'
    case 'optimized-too-large':
      return 'account.avatarTooLarge'
    case 'session-mismatch':
      return 'account.avatarSessionExpired'
    case 'profile-save-failed':
      return 'account.avatarSaveFailed'
    case 'invalid-path':
    case 'upload-failed':
    default:
      return 'account.avatarUploadFailed'
  }
}
