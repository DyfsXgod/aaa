import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useAuth } from './AuthContext'
import {
  addFavorite,
  fetchFavorites,
  mergeFavorites,
  removeFavorite,
  replaceFavorites,
} from '../api/me'
import {
  FavoritesController,
  type FavoritesApi,
  type FavoritesState,
  type KeyValueStorage,
} from './favoritesController'

interface FavoritesContextValue extends FavoritesState {
  favoriteCount: number
  isTeamFavorite: (id: string) => boolean
  isMatchFavorite: (id: string) => boolean
  isPlayerFavorite: (id: string) => boolean
  isLeagueFavorite: (id: string) => boolean
  toggleTeam: (id: string) => void
  toggleMatch: (id: string) => void
  togglePlayer: (id: string) => void
  toggleLeague: (id: string) => void
  clearAll: () => void
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null)

function getBrowserStorage(): KeyValueStorage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function createDefaultController(): FavoritesController {
  const api: FavoritesApi = {
    fetchFavorites,
    mergeFavorites,
    addFavorite,
    removeFavorite,
    replaceFavorites,
  }
  return new FavoritesController({ api, storage: getBrowserStorage() })
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const identityKey = user?.id ?? null

  const controllerRef = useRef<FavoritesController | null>(null)
  if (controllerRef.current === null) controllerRef.current = createDefaultController()
  const controller = controllerRef.current

  const subscribe = useCallback((listener: () => void) => controller.subscribe(listener), [controller])
  const getSnapshot = useCallback(() => controller.getSnapshot(), [controller])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot)

  // Immediately render the incoming identity's own state (cache/guest) instead
  // of the previous account's snapshot; the layout effect activates it and
  // starts the server sync before the browser paints.
  const activeState =
    snapshot.identity === identityKey ? snapshot.state : controller.previewState(identityKey)

  useLayoutEffect(() => {
    controller.setIdentity(identityKey)
  }, [controller, identityKey])

  useEffect(() => {
    if (!identityKey) return
    const refresh = () => {
      if (document.visibilityState === 'hidden') return
      controller.refreshFromServer()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [controller, identityKey])

  const value = useMemo<FavoritesContextValue>(() => {
    const state = activeState
    return {
      ...state,
      favoriteCount:
        state.teamIds.length + state.matchIds.length + state.playerIds.length + state.leagueIds.length,
      isTeamFavorite: (id) => state.teamIds.includes(id),
      isMatchFavorite: (id) => state.matchIds.includes(id),
      isPlayerFavorite: (id) => state.playerIds.includes(id),
      isLeagueFavorite: (id) => state.leagueIds.includes(id),
      toggleTeam: (id) => controller.toggle('team', id),
      toggleMatch: (id) => controller.toggle('match', id),
      togglePlayer: (id) => controller.toggle('player', id),
      toggleLeague: (id) => controller.toggle('league', id),
      clearAll: () => controller.clearAll(),
    }
  }, [activeState, controller])

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}

export function useFavorites() {
  const context = useContext(FavoritesContext)
  if (!context) throw new Error('useFavorites must be used inside FavoritesProvider')
  return context
}
