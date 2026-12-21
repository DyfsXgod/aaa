import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, X } from 'lucide-react'
import { useAuth } from './AuthContext'
import { FavoriteAuthPrompt } from '../components/favorites/FavoriteAuthPrompt'
import { resolveFavoriteGuestAuthAction } from '../lib/favoritesAuth'
import {
  addFavorite,
  fetchFavorites,
  mergeFavorites,
  removeFavorite,
  replaceFavorites,
} from '../api/me'
import { getAccessTokenForUser, refreshAccessTokenForUser } from '../api/tokenRefresh'
import { getSupabaseSync } from '../lib/supabase'
import {
  FavoritesController,
  type FavoritesApi,
  type FavoritesState,
  type KeyValueStorage,
} from './favoritesController'

interface FavoritesContextValue extends FavoritesState {
  favoriteCount: number
  syncError: boolean
  refreshFavorites: () => void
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
  const optionsFor = (context?: { accessToken: string | null }) => ({
    // Always pass the captured token (even null) so src/api/me never falls back
    // to reading a potentially different Supabase session at send time.
    accessToken: context?.accessToken ?? null,
  })
  const api: FavoritesApi = {
    fetchFavorites: (context) => fetchFavorites(optionsFor(context)),
    mergeFavorites: (items, context) => mergeFavorites(items, optionsFor(context)),
    addFavorite: (type, id, context) => addFavorite(type, id, optionsFor(context)),
    removeFavorite: (type, id, context) => removeFavorite(type, id, optionsFor(context)),
    replaceFavorites: (items, context) => replaceFavorites(items, optionsFor(context)),
  }
  return new FavoritesController({
    api,
    storage: getBrowserStorage(),
    resolveAccessToken: (identity) => getAccessTokenForUser(getSupabaseSync(), identity),
    refreshAccessToken: (identity) => refreshAccessTokenForUser(getSupabaseSync(), identity),
  })
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { user, configured } = useAuth()
  const identityKey = user?.id ?? null
  const [authPromptOpen, setAuthPromptOpen] = useState(false)
  const [authUnavailableOpen, setAuthUnavailableOpen] = useState(false)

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
    if (user) {
      setAuthPromptOpen(false)
      setAuthUnavailableOpen(false)
    } else if (configured) {
      setAuthUnavailableOpen(false)
    } else {
      setAuthPromptOpen(false)
    }
  }, [user, configured])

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
    const requireAuth = () => {
      const action = resolveFavoriteGuestAuthAction(Boolean(user), configured)
      if (action === 'allow') return true
      if (action === 'prompt') {
        setAuthUnavailableOpen(false)
        setAuthPromptOpen(true)
      } else {
        setAuthPromptOpen(false)
        setAuthUnavailableOpen(true)
      }
      return false
    }
    return {
      ...state,
      favoriteCount:
        state.teamIds.length + state.matchIds.length + state.playerIds.length + state.leagueIds.length,
      syncError: snapshot.identity === identityKey ? snapshot.syncError : false,
      refreshFavorites: () => {
        if (identityKey) controller.refreshFromServer()
      },
      isTeamFavorite: (id) => state.teamIds.includes(id),
      isMatchFavorite: (id) => state.matchIds.includes(id),
      isPlayerFavorite: (id) => state.playerIds.includes(id),
      isLeagueFavorite: (id) => state.leagueIds.includes(id),
      toggleTeam: (id) => {
        if (requireAuth()) controller.toggle('team', id)
      },
      toggleMatch: (id) => {
        if (requireAuth()) controller.toggle('match', id)
      },
      togglePlayer: (id) => {
        if (requireAuth()) controller.toggle('player', id)
      },
      toggleLeague: (id) => {
        if (requireAuth()) controller.toggle('league', id)
      },
      clearAll: () => {
        if (requireAuth()) controller.clearAll()
      },
    }
  }, [activeState, configured, controller, identityKey, snapshot.identity, snapshot.syncError, user])

  return (
    <FavoritesContext.Provider value={value}>
      {children}
      <FavoriteAuthPrompt
        open={authPromptOpen && configured && !user}
        onClose={() => setAuthPromptOpen(false)}
      />
      {authUnavailableOpen && !user && !configured && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-[100] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-amber/25 bg-panel px-4 py-3 text-xs text-amber shadow-card"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="leading-relaxed">{t('auth.configuredOff')}</span>
          <button
            type="button"
            onClick={() => setAuthUnavailableOpen(false)}
            aria-label={t('common.close')}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </FavoritesContext.Provider>
  )
}

export function useFavorites() {
  const context = useContext(FavoritesContext)
  if (!context) throw new Error('useFavorites must be used inside FavoritesProvider')
  return context
}
