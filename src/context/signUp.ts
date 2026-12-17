export interface SignUpSession {
  access_token: string
  user: { id: string }
}

export interface SignUpMetadataUpdate {
  username?: string | null
  username_pending?: boolean
}

export interface SignUpAuthClient {
  signUp(input: {
    email: string
    password: string
    options: {
      data: { username: string; username_pending?: boolean }
      emailRedirectTo: string
    }
  }): Promise<{
    data: { session: SignUpSession | null; user?: unknown }
    error: { message?: string } | null
  }>
  getSession(): Promise<{
    data: { session: SignUpSession | null }
    error?: unknown
  }>
  updateUser?(input: { data: SignUpMetadataUpdate }): Promise<unknown>
}

export interface SignUpProfileClient {
  fetchProfile(options: { accessToken: string }): Promise<{ username: string | null }>
  updateProfile(
    payload: { username: string },
    options: { accessToken: string },
  ): Promise<unknown>
}

export interface MetadataAuthClient {
  getSession(): Promise<{
    data: { session: SignUpSession | null }
    error?: unknown
  }>
  updateUser?(input: { data: SignUpMetadataUpdate }): Promise<unknown>
}

export type MetadataUpdateOutcome =
  | { ok: true }
  | { ok: false; reason: 'identity-mismatch' | 'update-failed' | 'unavailable' }

export type SessionCheckOutcome = 'ok' | 'identity-mismatch' | 'unavailable'

export interface SignUpResult {
  ok: boolean
  message: string
  authenticated?: boolean
  /** True when auth succeeded but the profile PATCH must be retried. */
  profilePending?: boolean
  /** True when the pending account no longer has a Supabase session. */
  sessionExpired?: boolean
}

export type SignUpAuthErrorMapper = (error: unknown) => SignUpResult

export interface PendingSignUp {
  userId: string
  /** Normalized (trimmed, lowercased) email of the created Supabase user. */
  email: string
  username: string
}

export type PendingSignUpReadResult =
  | { status: 'found'; value: string }
  | { status: 'missing' }
  | { status: 'error' }

export interface PendingSignUpStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
  readItem?(key: string): PendingSignUpReadResult
  listKeys?(): string[]
}

export interface SignUpCoordinatorOptions {
  /** Test/override hook for password-change detection. */
  passwordFingerprint?: (password: string) => Promise<string | null>
}

/** Legacy single-key pending record; kept for migration/backward compatibility. */
export const PENDING_SIGNUP_STORAGE_KEY = 'footly.signup.pending.v1'

/** Per-user pending key prevents one account from overwriting another. */
export function pendingSignUpStorageKey(userId: string): string {
  return `${PENDING_SIGNUP_STORAGE_KEY}.${encodeURIComponent(userId)}`
}

/** Returns true for the legacy key and every per-user pending key. */
export function isPendingSignUpStorageKey(key: string | null): boolean {
  if (key === null) return true
  return (
    key === PENDING_SIGNUP_STORAGE_KEY ||
    key.startsWith(`${PENDING_SIGNUP_STORAGE_KEY}.`)
  )
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

async function defaultPasswordFingerprint(password: string): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle
    if (!subtle) return null
    const bytes = new TextEncoder().encode(password)
    const digest = await subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
  } catch {
    return null
  }
}

function resultError(result: unknown): unknown {
  if (!result || typeof result !== 'object') return null
  const error = (result as { error?: unknown }).error
  return error ?? null
}

function responseUserId(result: unknown): string | null {
  if (!result || typeof result !== 'object') return null
  const data = (result as { data?: unknown }).data
  if (!data || typeof data !== 'object') return null
  const user = (data as { user?: unknown }).user
  if (!user || typeof user !== 'object') return null
  const id = (user as { id?: unknown }).id
  return typeof id === 'string' && id ? id : null
}

/**
 * Checks the actual Supabase session (not just React state) against the
 * expected user id. A getSession failure is reported as unavailable, never as
 * a valid identity.
 */
export async function checkActiveSessionForUser(
  auth: Pick<SignUpAuthClient, 'getSession'> | null | undefined,
  expectedUserId: string,
): Promise<SessionCheckOutcome> {
  if (!auth || !expectedUserId) return 'unavailable'
  let result: Awaited<ReturnType<Pick<SignUpAuthClient, 'getSession'>['getSession']>>
  try {
    result = await auth.getSession()
  } catch {
    return 'unavailable'
  }
  if (result.error) return 'unavailable'
  const session = result.data?.session ?? null
  if (!session) return 'unavailable'
  const sessionUserId = session.user?.id
  if (typeof sessionUserId === 'string' && sessionUserId !== expectedUserId) {
    return 'identity-mismatch'
  }
  if (sessionUserId !== expectedUserId || !session.access_token) {
    return 'unavailable'
  }
  return 'ok'
}

/**
 * Writes username metadata only for expectedUserId. Verifies the current
 * Supabase session immediately before updateUser and again after the call, and
 * inspects the returned user id when Supabase provides one.
 */
export async function updateUsernameMetadata(
  auth: MetadataAuthClient | SignUpAuthClient | null | undefined,
  expectedUserId: string,
  data: SignUpMetadataUpdate,
): Promise<MetadataUpdateOutcome> {
  if (!auth || !expectedUserId) return { ok: false, reason: 'unavailable' }
  if (typeof auth.updateUser !== 'function') {
    return { ok: false, reason: 'unavailable' }
  }

  const preCheck = await checkActiveSessionForUser(auth, expectedUserId)
  if (preCheck === 'unavailable') return { ok: false, reason: 'unavailable' }
  if (preCheck === 'identity-mismatch') {
    return { ok: false, reason: 'identity-mismatch' }
  }

  let result: unknown
  try {
    result = await auth.updateUser({ data })
  } catch {
    return { ok: false, reason: 'update-failed' }
  }
  if (resultError(result)) return { ok: false, reason: 'update-failed' }

  const returnedUserId = responseUserId(result)
  if (returnedUserId && returnedUserId !== expectedUserId) {
    return { ok: false, reason: 'identity-mismatch' }
  }

  const postCheck = await checkActiveSessionForUser(auth, expectedUserId)
  if (postCheck === 'unavailable') return { ok: false, reason: 'unavailable' }
  if (postCheck === 'identity-mismatch') {
    return { ok: false, reason: 'identity-mismatch' }
  }
  return { ok: true }
}

function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined
  const status = (error as { status?: unknown }).status
  return typeof status === 'number' ? status : undefined
}

export function mapProfileSaveError(error: unknown): string {
  const status = errorStatus(error)
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (status === 409) return 'auth.errors.usernameTaken'
  if (status === 400 && message.includes('username')) return 'auth.errors.usernameInvalid'
  return 'auth.errors.profileSaveFailed'
}

type RawPendingRead =
  | { status: 'found'; raw: string }
  | { status: 'missing' }
  | { status: 'error' }

type ParsedPendingRead =
  | { status: 'found'; pending: PendingSignUp; raw: string }
  | { status: 'missing' }
  | { status: 'invalid' }
  | { status: 'error' }

type UserPendingRead =
  | { status: 'found'; pending: PendingSignUp }
  | { status: 'missing' }
  | { status: 'invalid' }
  | { status: 'error' }

function parsePendingRecord(raw: string): PendingSignUp | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const record = parsed as Partial<PendingSignUp>
    if (
      typeof record.userId !== 'string' ||
      !record.userId.trim() ||
      typeof record.email !== 'string' ||
      !record.email.trim()
    ) {
      return null
    }
    return {
      userId: record.userId.trim(),
      email: normalizeEmail(record.email),
      username: typeof record.username === 'string' ? record.username.trim() : '',
    }
  } catch {
    return null
  }
}

function readRawPending(
  storage: PendingSignUpStorage | null,
  key: string,
): RawPendingRead {
  if (!storage) return { status: 'missing' }
  try {
    if (typeof storage.readItem === 'function') {
      const result = storage.readItem(key)
      if (result.status === 'found') return { status: 'found', raw: result.value }
      if (result.status === 'error') return { status: 'error' }
      return { status: 'missing' }
    }
    const raw = storage.getItem(key)
    return raw === null ? { status: 'missing' } : { status: 'found', raw }
  } catch {
    return { status: 'error' }
  }
}

function readParsedPending(
  storage: PendingSignUpStorage | null,
  key: string,
): ParsedPendingRead {
  const raw = readRawPending(storage, key)
  if (raw.status !== 'found') return raw
  const pending = parsePendingRecord(raw.raw)
  if (!pending) return { status: 'invalid' }
  return { status: 'found', pending, raw: raw.raw }
}

/**
 * Reads only pending data belonging to userId. Legacy records are migrated to
 * the per-user key only when their owner matches; corrupt, ambiguous, or
 * foreign legacy records are never overwritten or deleted.
 */
function readPendingForUser(
  storage: PendingSignUpStorage | null,
  userId: string,
): UserPendingRead {
  if (!storage || !userId) return { status: 'missing' }
  const key = pendingSignUpStorageKey(userId)
  const specific = readParsedPending(storage, key)
  if (specific.status === 'error') return { status: 'error' }
  if (specific.status === 'invalid') return { status: 'invalid' }
  if (specific.status === 'found') {
    if (specific.pending.userId !== userId) return { status: 'invalid' }
    return { status: 'found', pending: specific.pending }
  }

  const legacy = readParsedPending(storage, PENDING_SIGNUP_STORAGE_KEY)
  if (legacy.status === 'error') return { status: 'error' }
  if (legacy.status !== 'found') return { status: 'missing' }
  if (legacy.pending.userId !== userId) return { status: 'missing' }

  // Verified owner matches the active user: migrate to the per-user key first,
  // then remove only the exact legacy value that was migrated.
  try {
    storage.setItem(key, legacy.raw)
  } catch {
    // Keep using the legacy record as a fallback; do not remove it.
    return { status: 'found', pending: legacy.pending }
  }
  const migrated = readParsedPending(storage, key)
  if (migrated.status !== 'found' || migrated.pending.userId !== userId) {
    return { status: 'found', pending: legacy.pending }
  }
  const legacyAgain = readParsedPending(storage, PENDING_SIGNUP_STORAGE_KEY)
  if (
    legacyAgain.status === 'found' &&
    legacyAgain.pending.userId === userId &&
    legacyAgain.raw === legacy.raw
  ) {
    try {
      storage.removeItem(PENDING_SIGNUP_STORAGE_KEY)
    } catch {
      // Another attempt can migrate/clean the legacy key later.
    }
  }
  return { status: 'found', pending: migrated.pending }
}

function getStorageKeys(storage: PendingSignUpStorage | null): string[] | null {
  if (!storage) return null
  if (typeof storage.listKeys === 'function') {
    try {
      return storage.listKeys()
    } catch {
      return null
    }
  }
  const candidate = storage as unknown as {
    length?: unknown
    key?: unknown
  }
  if (typeof candidate.length === 'number' && typeof candidate.key === 'function') {
    try {
      const keys: string[] = []
      for (let index = 0; index < candidate.length; index += 1) {
        const key = (candidate.key as (index: number) => string | null)(index)
        if (typeof key === 'string') keys.push(key)
      }
      return keys
    } catch {
      return null
    }
  }
  return null
}

/** Discovers a single stored pending record when no active user is known yet. */
function discoverStoredPending(
  storage: PendingSignUpStorage | null,
): UserPendingRead {
  if (!storage) return { status: 'missing' }
  const keys = getStorageKeys(storage)
  if (keys) {
    const prefix = `${PENDING_SIGNUP_STORAGE_KEY}.`
    const perUser = keys.filter((key) => key.startsWith(prefix))
    if (perUser.length > 0) {
      const found: PendingSignUp[] = []
      for (const key of perUser) {
        const parsed = readParsedPending(storage, key)
        if (parsed.status === 'error') return { status: 'error' }
        if (
          parsed.status === 'found' &&
          pendingSignUpStorageKey(parsed.pending.userId) === key
        ) {
          found.push(parsed.pending)
        }
      }
      if (found.length === 1) return { status: 'found', pending: found[0] }
      // Multiple per-user records are ambiguous without an active session.
      if (found.length > 1) return { status: 'missing' }
    }
  }
  const legacy = readParsedPending(storage, PENDING_SIGNUP_STORAGE_KEY)
  if (legacy.status === 'found') {
    return { status: 'found', pending: legacy.pending }
  }
  if (legacy.status === 'error') return { status: 'error' }
  return { status: 'missing' }
}

/**
 * Rebuilds a pending signup from Supabase user metadata when localStorage was
 * cleared/opened in a new tab. Only non-secret metadata is used.
 */
export function pendingSignUpFromUserMetadata(user: {
  id?: string | null
  email?: string | null
  user_metadata?: Record<string, unknown> | null
} | null | undefined): PendingSignUp | null {
  if (!user || typeof user.id !== 'string' || !user.id.trim()) return null
  const metadata = user.user_metadata ?? {}
  if (metadata.username_pending !== true) return null
  const username =
    typeof metadata.username === 'string' ? metadata.username.trim() : ''
  const email = typeof user.email === 'string' ? normalizeEmail(user.email) : ''
  if (!username || !email) return null
  return {
    userId: user.id.trim(),
    email,
    username,
  }
}

export function pendingSignUpForActiveUser(
  pending: PendingSignUp | null,
  activeUserId: string | null,
): PendingSignUp | null {
  if (!pending || !activeUserId || pending.userId !== activeUserId) return null
  return pending
}

/**
 * Chooses the pending source for an active session: stored pending for the
 * same user wins; otherwise fall back to non-secret user metadata. A record
 * belonging to another user is never returned.
 */
export function resolvePendingSignUpForSession(
  pendingFromStorage: PendingSignUp | null,
  user: {
    id?: string | null
    email?: string | null
    user_metadata?: Record<string, unknown> | null
  } | null | undefined,
): PendingSignUp | null {
  if (!user || typeof user.id !== 'string' || !user.id.trim()) return null
  const activeUserId = user.id.trim()
  const stored = pendingSignUpForActiveUser(pendingFromStorage, activeUserId)
  if (stored) return stored
  return pendingSignUpFromUserMetadata(user)
}

export interface SignInUsernameSyncInput {
  metadata: Record<string, unknown> | null | undefined
  profileUsername: string | null
  accessToken: string
  expectedUserId: string
  auth: MetadataAuthClient
  updateProfile: (
    payload: { username: string },
    options: { accessToken: string },
  ) => Promise<unknown>
}

export interface SignInUsernameSyncResult {
  ok: boolean
  message?: string
  /** True when the profile PATCH succeeded from pending metadata. */
  synced?: boolean
  /** True when the profile now has a username (existing or freshly synced). */
  profileComplete?: boolean
  /** False only when metadata needed reconciliation and Supabase rejected/failed it. */
  metadataSynced?: boolean
  metadataError?: 'identity-mismatch' | 'update-failed' | 'unavailable'
  pendingUsername?: string
}

/**
 * Reconcile user_metadata.username with the server profile on sign-in.
 *
 * The profile is the source of truth: metadata is only applied when the profile
 * has no username AND the signup flow explicitly marked metadata as pending.
 * A username intentionally cleared from the profile is never restored from old
 * metadata.
 */
export async function syncPendingUsernameOnSignIn(
  input: SignInUsernameSyncInput,
): Promise<SignInUsernameSyncResult> {
  const metadata = input.metadata ?? {}
  const metadataUsername =
    typeof metadata.username === 'string' ? metadata.username.trim() : ''
  const pendingFlag = metadata.username_pending === true

  const applyMetadata = async (
    data: SignUpMetadataUpdate,
  ): Promise<MetadataUpdateOutcome> =>
    updateUsernameMetadata(input.auth, input.expectedUserId, data)

  if (input.profileUsername) {
    if (metadataUsername !== input.profileUsername || pendingFlag) {
      const outcome = await applyMetadata({
        username: input.profileUsername,
        username_pending: false,
      })
      if (!outcome.ok) {
        return {
          ok: false,
          synced: false,
          profileComplete: true,
          metadataSynced: false,
          metadataError: outcome.reason,
          pendingUsername: input.profileUsername,
          message:
            outcome.reason === 'identity-mismatch'
              ? 'auth.errors.identityMismatch'
              : 'auth.errors.profileSaveFailed',
        }
      }
    }
    return { ok: true, synced: false, profileComplete: true, metadataSynced: true }
  }

  if (!pendingFlag || !metadataUsername) {
    return { ok: true, synced: false, profileComplete: false, metadataSynced: true }
  }

  const preSession = await checkActiveSessionForUser(input.auth, input.expectedUserId)
  if (preSession === 'identity-mismatch') {
    return {
      ok: false,
      synced: false,
      profileComplete: false,
      metadataSynced: false,
      metadataError: 'identity-mismatch',
      message: 'auth.errors.identityMismatch',
    }
  }
  if (preSession === 'unavailable') {
    return {
      ok: false,
      synced: false,
      profileComplete: false,
      metadataSynced: false,
      metadataError: 'unavailable',
      message: 'auth.errors.profileSaveFailed',
    }
  }

  try {
    await input.updateProfile(
      { username: metadataUsername },
      { accessToken: input.accessToken },
    )
    const outcome = await applyMetadata({
      username: metadataUsername,
      username_pending: false,
    })
    if (!outcome.ok) {
      return {
        ok: false,
        synced: outcome.reason !== 'identity-mismatch',
        profileComplete: true,
        metadataSynced: false,
        metadataError: outcome.reason,
        message:
          outcome.reason === 'identity-mismatch'
            ? 'auth.errors.identityMismatch'
            : 'auth.errors.profileSaveFailed',
        pendingUsername: metadataUsername,
      }
    }
    return { ok: true, synced: true, profileComplete: true, metadataSynced: true }
  } catch (error) {
    return {
      ok: false,
      synced: false,
      profileComplete: false,
      message: mapProfileSaveError(error),
      pendingUsername: metadataUsername,
    }
  }
}

type SessionLookup =
  | { status: 'ok'; session: SignUpSession | null }
  | { status: 'error' }

async function readSession(auth: SignUpAuthClient): Promise<SessionLookup> {
  try {
    const result = await auth.getSession()
    if (result.error) return { status: 'error' }
    return { status: 'ok', session: result.data?.session ?? null }
  } catch {
    return { status: 'error' }
  }
}

/**
 * Coordinates Supabase signup with the required profile PATCH.
 *
 * The pending record stores only non-secret identifiers (user id, normalized
 * email, last username attempt) in local storage for cross-tab/reload recovery.
 * Access tokens and passwords are never persisted. If Supabase creates the auth
 * user and returns a session but PATCH /api/me fails, the existing session is
 * kept (no privileged client-side delete) and the next attempt retries only the
 * profile PATCH for the same user id and email.
 */
export class SignUpCoordinator {
  private pending: PendingSignUp | null
  /** In-memory only; never written to localStorage/sessionStorage. */
  private pendingPasswordMarker: string | null = null
  private storage: PendingSignUpStorage | null
  private fingerprintPassword: (password: string) => Promise<string | null>
  /** Active owner of this tab, used to distinguish logout from visiting as B. */
  private activeUserId: string | null = null

  constructor(
    storage: PendingSignUpStorage | null = null,
    options: SignUpCoordinatorOptions = {},
  ) {
    this.storage = storage
    this.fingerprintPassword = options.passwordFingerprint ?? defaultPasswordFingerprint
    const initial = discoverStoredPending(storage)
    this.pending = initial.status === 'found' ? initial.pending : null
  }

  get pendingSignUp(): PendingSignUp | null {
    return this.pending ? { ...this.pending } : null
  }

  get hasPendingProfile(): boolean {
    return this.pending !== null
  }

  /**
   * Clears this tab's memory and removes persistent pending data only when the
   * stored record is verified to belong to userId. A missing userId never
   * deletes persistent data.
   */
  resetForUser(userId: string | null): void {
    this.pending = null
    this.pendingPasswordMarker = null
    this.activeUserId = null
    if (!userId) return
    const stored = readPendingForUser(this.storage, userId)
    if (stored.status === 'found' && stored.pending.userId === userId) {
      this.removeStoredPendingForUser(userId)
    } else if (stored.status === 'missing') {
      // Confirmed absent in the active driver; clear only this user's mirrored
      // fallback key, never a foreign legacy record.
      this.safeRemoveKey(pendingSignUpStorageKey(userId))
    }
    // On read/invalid errors keep persistent data untouched.
  }

  /** Backward-compatible reset: owner-aware when an owner is known. */
  reset(): void {
    this.resetForUser(this.pending?.userId ?? null)
  }

  /** Drop only this tab's in-memory copy; keep other users' stored pending. */
  discardInMemoryPending(): void {
    this.pending = null
    this.pendingPasswordMarker = null
  }

  clearPending(userId?: string): void {
    if (!userId) {
      // Without a verified owner only drop the in-memory copy.
      this.discardInMemoryPending()
      return
    }
    if (this.pending?.userId === userId) {
      this.pending = null
      this.pendingPasswordMarker = null
    }
    // Inspect persistent storage independently from the in-memory record.
    const stored = readPendingForUser(this.storage, userId)
    if (stored.status === 'found' && stored.pending.userId === userId) {
      this.removeStoredPendingForUser(userId)
    } else if (stored.status === 'missing') {
      this.safeRemoveKey(pendingSignUpStorageKey(userId))
    }
    // On read errors or foreign/corrupt records, do not delete storage.
  }

  /**
   * Keep the coordinator aligned with the active Supabase user. Token refresh
   * for the same user keeps pending. Logging out of the pending owner clears its
   * record; a different user visiting in another tab must not delete pending
   * data belonging to user A.
   */
  syncActiveUser(userId: string | null): void {
    const previousActive = this.activeUserId
    this.activeUserId = userId
    if (userId === null) {
      if (this.pending && previousActive === this.pending.userId) {
        // The pending owner explicitly logged out in this tab.
        this.resetForUser(previousActive)
        return
      }
      // A logged-out/visiting tab must not delete another user's stored record.
      this.discardInMemoryPending()
      return
    }

    const sameOwner = this.pending?.userId === userId
    const stored = readPendingForUser(this.storage, userId)
    if (stored.status === 'found') {
      if (!sameOwner) this.pendingPasswordMarker = null
      this.pending = stored.pending
      return
    }
    if (stored.status === 'error') {
      if (!sameOwner) this.discardInMemoryPending()
      return
    }
    if (stored.status === 'missing' || stored.status === 'invalid') {
      if (!sameOwner) this.discardInMemoryPending()
      // Same-owner memory is retained on ambiguous/invalid reads; explicit
      // reloadFromStorage handles confirmed deletion by another tab.
    }
  }

  /**
   * Reload pending data written/removed by another tab for the active (or
   * explicitly provided) user. A storage read failure preserves the last known
   * in-memory record instead of treating it as deleted.
   */
  reloadFromStorage(activeUserId?: string | null): PendingSignUp | null {
    const target =
      activeUserId === undefined
        ? this.pending?.userId ?? this.activeUserId
        : activeUserId

    if (target) {
      const stored = readPendingForUser(this.storage, target)
      if (stored.status === 'error') {
        return this.pending?.userId === target ? { ...this.pending } : null
      }
      if (stored.status === 'found') {
        if (this.pending?.userId !== target) this.pendingPasswordMarker = null
        this.pending = stored.pending
        return { ...stored.pending }
      }
      if (stored.status === 'missing') {
        if (this.pending?.userId === target) {
          this.pending = null
          this.pendingPasswordMarker = null
        }
        // Clear mirrored fallback copies for this confirmed-missing user key.
        this.safeRemoveKey(pendingSignUpStorageKey(target))
        return null
      }
      // Invalid record: detach from UI but do not overwrite/delete raw data.
      if (this.pending?.userId === target) {
        this.pending = null
        this.pendingPasswordMarker = null
      }
      return null
    }

    const discovered = discoverStoredPending(this.storage)
    if (discovered.status === 'error') return null
    if (discovered.status === 'found') {
      if (this.pending?.userId !== discovered.pending.userId) {
        this.pendingPasswordMarker = null
      }
      this.pending = discovered.pending
      return { ...discovered.pending }
    }
    return null
  }

  /** Save a minimal pending record reconstructed from user metadata. */
  restorePending(pending: PendingSignUp): PendingSignUp {
    const restored: PendingSignUp = {
      userId: pending.userId.trim(),
      email: normalizeEmail(pending.email),
      username: pending.username.trim(),
    }
    this.activeUserId = restored.userId
    this.setPending(restored, null)
    return { ...restored }
  }

  async rememberPendingProfile(input: {
    userId: string
    email: string
    username: string
    password?: string
    /** Actual Supabase session check performed again after async fingerprinting. */
    verifyActiveSession?: (expectedUserId: string) => Promise<SessionCheckOutcome>
  }): Promise<PendingSignUp | null> {
    const marker = input.password
      ? await this.fingerprintPassword(input.password)
      : null

    if (input.verifyActiveSession) {
      let check: SessionCheckOutcome
      try {
        check = await input.verifyActiveSession(input.userId)
      } catch {
        check = 'unavailable'
      }
      if (check !== 'ok') return null
    }

    const pending: PendingSignUp = {
      userId: input.userId,
      email: normalizeEmail(input.email),
      username: input.username.trim(),
    }
    this.activeUserId = input.userId
    this.setPending(pending, marker)
    return { ...pending }
  }

  private setPending(pending: PendingSignUp, passwordMarker: string | null): void {
    this.pending = pending
    this.pendingPasswordMarker = passwordMarker
    this.writeStoredPending(pending)
  }

  private writeStoredPending(pending: PendingSignUp): void {
    if (!this.storage) return
    const serialized = JSON.stringify(pending)
    try {
      this.storage.setItem(pendingSignUpStorageKey(pending.userId), serialized)
    } catch {
      // storage unavailable; in-memory pending still works for this tab
    }
    // Optional legacy mirror for older clients: only fill it when absent or
    // owned by the same user. Never overwrite another/corrupt legacy record.
    const legacy = readParsedPending(this.storage, PENDING_SIGNUP_STORAGE_KEY)
    if (
      legacy.status === 'missing' ||
      (legacy.status === 'found' && legacy.pending.userId === pending.userId)
    ) {
      try {
        this.storage.setItem(PENDING_SIGNUP_STORAGE_KEY, serialized)
      } catch {
        // legacy compatibility is best-effort
      }
    }
  }

  private removeStoredPendingForUser(userId: string): void {
    this.safeRemoveKey(pendingSignUpStorageKey(userId))
    const legacy = readParsedPending(this.storage, PENDING_SIGNUP_STORAGE_KEY)
    if (legacy.status === 'found' && legacy.pending.userId === userId) {
      this.safeRemoveKey(PENDING_SIGNUP_STORAGE_KEY)
    }
  }

  private safeRemoveKey(key: string): void {
    if (!this.storage) return
    try {
      this.storage.removeItem(key)
    } catch {
      // storage unavailable
    }
  }

  async signUp(input: {
    email: string
    password: string
    username: string
    redirectTo: string
    auth: SignUpAuthClient
    profiles: SignUpProfileClient
    mapAuthError: SignUpAuthErrorMapper
  }): Promise<SignUpResult> {
    const username = input.username.trim()
    const normalizedEmail = normalizeEmail(input.email)

    if (this.pending) {
      const pending = this.pending
      const lookup = await readSession(input.auth)

      if (lookup.status === 'error') {
        // Transient session lookup failure: retain pending and never create a
        // second auth user or clear recovery state.
        return {
          ok: false,
          message: 'auth.errors.profileSaveFailed',
          profilePending: true,
        }
      }

      const session = lookup.session
      if (session?.user?.id === pending.userId && session.access_token) {
        if (normalizedEmail !== pending.email) {
          return { ok: false, message: 'auth.errors.emailMismatch', profilePending: true }
        }
        if (!this.pendingPasswordMarker) {
          // Without a password fingerprint (for example Web Crypto unavailable)
          // a normal signup retry cannot verify that the password is unchanged.
          // Use the authenticated recovery flow instead.
          return {
            ok: false,
            message: 'auth.errors.recoveryRequired',
            profilePending: true,
          }
        }
        const marker = await this.fingerprintPassword(input.password)
        if (!marker) {
          return {
            ok: false,
            message: 'auth.errors.recoveryRequired',
            profilePending: true,
          }
        }
        if (marker !== this.pendingPasswordMarker) {
          return {
            ok: false,
            message: 'auth.errors.passwordChanged',
            profilePending: true,
          }
        }
        return this.verifyAndSaveProfile(
          pending,
          username,
          session.access_token,
          input.auth,
          input.profiles,
        )
      }

      if (session?.user?.id && session.user.id !== pending.userId) {
        // A different account became active. Drop only this tab's in-memory
        // pending copy; never patch B and do not delete A's stored recovery.
        this.discardInMemoryPending()
        return { ok: false, message: 'auth.errors.profileSaveFailed' }
      }

      // Confirmed absence of the pending account's session. Do not silently
      // start a second signup; tell the UI the session expired and let the user
      // go to sign-in. Only this pending owner's record may be removed.
      this.resetForUser(pending.userId)
      return {
        ok: false,
        message: 'auth.sessionExpired',
        sessionExpired: true,
      }
    }

    try {
      const { data, error } = await input.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: { username, username_pending: true },
          emailRedirectTo: input.redirectTo,
        },
      })
      if (error) return input.mapAuthError(error)

      if (!data.session) {
        return { ok: true, message: 'auth.confirmEmail' }
      }

      const session = data.session
      const pending: PendingSignUp = {
        userId: session.user.id,
        email: normalizedEmail,
        username,
      }
      const marker = await this.fingerprintPassword(input.password)
      this.activeUserId = session.user.id
      this.setPending(pending, marker)
      return await this.saveProfile(
        pending,
        username,
        session.access_token,
        input.auth,
        input.profiles,
      )
    } catch (error) {
      return input.mapAuthError(error)
    }
  }

  /**
   * Finish a pending registration from the existing Supabase session without
   * calling auth.signUp again and without requiring the password.
   */
  async completePendingSignUp(input: {
    username: string
    auth: SignUpAuthClient
    profiles: SignUpProfileClient
  }): Promise<SignUpResult> {
    const pending = this.pending
    if (!pending) {
      return { ok: false, message: 'auth.errors.profileSaveFailed' }
    }

    const lookup = await readSession(input.auth)
    if (lookup.status === 'error') {
      return {
        ok: false,
        message: 'auth.errors.profileSaveFailed',
        profilePending: true,
      }
    }

    const session = lookup.session
    if (!session?.access_token || session.user?.id !== pending.userId) {
      if (session?.user?.id && session.user.id !== pending.userId) {
        // A different account is active in this tab: do not delete A's pending
        // record; only detach it from this tab's memory.
        this.discardInMemoryPending()
      } else {
        // Confirmed session absence for this tab's pending owner.
        this.resetForUser(pending.userId)
      }
      return {
        ok: false,
        message: 'auth.sessionExpired',
        sessionExpired: true,
      }
    }

    return this.verifyAndSaveProfile(
      pending,
      input.username.trim(),
      session.access_token,
      input.auth,
      input.profiles,
    )
  }

  /**
   * Always read the current profile before writing a recovered username. If a
   * newer username already exists (AccountPage/another tab), profile is the
   * source of truth and no PATCH is sent.
   */
  private async verifyAndSaveProfile(
    pending: PendingSignUp,
    username: string,
    accessToken: string,
    auth: SignUpAuthClient,
    profiles: SignUpProfileClient,
  ): Promise<SignUpResult> {
    let profile: { username: string | null }
    try {
      profile = await profiles.fetchProfile({ accessToken })
    } catch (error) {
      return {
        ok: false,
        message: mapProfileSaveError(error),
        profilePending: true,
      }
    }

    const afterProfileCheck = await checkActiveSessionForUser(auth, pending.userId)
    if (afterProfileCheck === 'identity-mismatch') {
      return {
        ok: false,
        message: 'auth.errors.identityMismatch',
        profilePending: true,
      }
    }
    if (afterProfileCheck === 'unavailable') {
      return {
        ok: false,
        message: 'auth.errors.profileSaveFailed',
        profilePending: true,
      }
    }

    if (profile.username) {
      const metadata = await updateUsernameMetadata(auth, pending.userId, {
        username: profile.username,
        username_pending: false,
      })
      if (!metadata.ok && metadata.reason === 'identity-mismatch') {
        return {
          ok: false,
          message: 'auth.errors.identityMismatch',
          profilePending: true,
        }
      }
      if (metadata.ok) {
        this.clearPending(pending.userId)
        return { ok: true, message: 'auth.signUp', authenticated: true }
      }
      this.setPending({ ...pending }, this.pendingPasswordMarker)
      return {
        ok: false,
        message: 'auth.errors.profileSaveFailed',
        profilePending: true,
      }
    }

    return this.saveProfile(pending, username, accessToken, auth, profiles)
  }

  private async saveProfile(
    pending: PendingSignUp,
    username: string,
    accessToken: string,
    auth: SignUpAuthClient,
    profiles: SignUpProfileClient,
  ): Promise<SignUpResult> {
    const beforePatch = await checkActiveSessionForUser(auth, pending.userId)
    if (beforePatch === 'identity-mismatch') {
      return {
        ok: false,
        message: 'auth.errors.identityMismatch',
        profilePending: true,
      }
    }
    if (beforePatch === 'unavailable') {
      return {
        ok: false,
        message: 'auth.errors.profileSaveFailed',
        profilePending: true,
      }
    }

    try {
      await profiles.updateProfile({ username }, { accessToken })
    } catch (error) {
      // Keep the existing Supabase user/session for a retry; do not fake a
      // rollback by deleting the auth user from the browser. Persist the latest
      // username attempt so reload recovery pre-fills the right form.
      this.setPending({ ...pending, username }, this.pendingPasswordMarker)
      return {
        ok: false,
        message: mapProfileSaveError(error),
        profilePending: true,
      }
    }

    const metadata = await updateUsernameMetadata(auth, pending.userId, {
      username,
      username_pending: false,
    })
    if (metadata.ok) {
      this.clearPending(pending.userId)
      return { ok: true, message: 'auth.signUp', authenticated: true }
    }
    if (metadata.reason === 'identity-mismatch') {
      return {
        ok: false,
        message: 'auth.errors.identityMismatch',
        profilePending: true,
      }
    }
    // Profile PATCH succeeded, but metadata sync failed for the same user.
    // Keep pending so the recovery flow can retry metadata without another PATCH.
    this.setPending({ ...pending, username }, this.pendingPasswordMarker)
    return {
      ok: false,
      message: 'auth.errors.profileSaveFailed',
      profilePending: true,
    }
  }
}
