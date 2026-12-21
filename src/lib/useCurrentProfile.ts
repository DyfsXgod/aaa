import { useEffect, useSyncExternalStore } from 'react'
import { fetchProfile } from '../api/me'
import type { RemoteProfile } from './profileData'
import {
  ProfileLoadError,
  profileStore,
  type ProfileSnapshot,
} from './profileStore'
import { subscribeToProfileUpdates } from './profileUpdates'
import { fetchProfileWithFreshSession } from './sessionAccess'
import { loadSupabase } from './supabase'

async function loadProfileForUser(userId: string): Promise<RemoteProfile> {
  const client = await loadSupabase()
  const result = await fetchProfileWithFreshSession(
    client,
    userId,
    (options) => fetchProfile(options),
  )
  if (!result.ok) throw new ProfileLoadError(result.reason)
  return result.profile
}

/**
 * Subscribes a UI surface to the shared profile snapshot for the active user.
 * The initial render synchronously reflects the cached/loading state, avoiding
 * any frame where email or a default avatar is shown before GET /api/me.
 */
export function useCurrentProfile(
  userId: string | null,
  authLoading: boolean,
): ProfileSnapshot {
  const activeUserId = authLoading ? null : userId

  const snapshot = useSyncExternalStore(
    profileStore.subscribe,
    () => profileStore.getSnapshot(activeUserId),
    () => profileStore.getSnapshot(activeUserId),
  )

  useEffect(() => {
    if (authLoading) return
    if (!activeUserId) {
      profileStore.clear()
      return
    }
    void profileStore.ensureProfile(activeUserId, loadProfileForUser)
  }, [activeUserId, authLoading])

  useEffect(() => {
    if (authLoading || !activeUserId) return
    return subscribeToProfileUpdates((update) => {
      if (update.userId !== activeUserId) return
      profileStore.applyProfileUpdate(update)
    })
  }, [activeUserId, authLoading])

  return snapshot
}
