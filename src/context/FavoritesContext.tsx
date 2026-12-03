import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

interface FavoritesState {
  teamIds: string[]
  matchIds: string[]
}

interface FavoritesContextValue extends FavoritesState {
  favoriteCount: number
  isTeamFavorite: (teamId: string) => boolean
  isMatchFavorite: (matchId: string) => boolean
  toggleTeam: (teamId: string) => void
  toggleMatch: (matchId: string) => void
  clearAll: () => void
}

const STORAGE_KEY = 'footly.favorites.v1'

const initialState: FavoritesState = {
  teamIds: ['arsenal', 'real-madrid', 'psg'],
  matchIds: ['m-live-1', 'm-live-4'],
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null)

function readStoredFavorites(): FavoritesState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialState
    const parsed = JSON.parse(raw) as Partial<FavoritesState>
    return {
      teamIds: Array.isArray(parsed.teamIds) ? parsed.teamIds : initialState.teamIds,
      matchIds: Array.isArray(parsed.matchIds) ? parsed.matchIds : initialState.matchIds,
    }
  } catch {
    return initialState
  }
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FavoritesState>(readStoredFavorites)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Demo-only persistence; ignore unavailable storage.
    }
  }, [state])

  const value = useMemo<FavoritesContextValue>(() => {
    const toggle = (key: keyof FavoritesState, id: string) => {
      setState((current) => {
        const exists = current[key].includes(id)
        return {
          ...current,
          [key]: exists ? current[key].filter((item) => item !== id) : [...current[key], id],
        }
      })
    }

    return {
      ...state,
      favoriteCount: state.teamIds.length + state.matchIds.length,
      isTeamFavorite: (teamId) => state.teamIds.includes(teamId),
      isMatchFavorite: (matchId) => state.matchIds.includes(matchId),
      toggleTeam: (teamId) => toggle('teamIds', teamId),
      toggleMatch: (matchId) => toggle('matchIds', matchId),
      clearAll: () => setState({ teamIds: [], matchIds: [] }),
    }
  }, [state])

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}

export function useFavorites() {
  const context = useContext(FavoritesContext)
  if (!context) throw new Error('useFavorites must be used inside FavoritesProvider')
  return context
}
