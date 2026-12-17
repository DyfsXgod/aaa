import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FavoritesController,
  GUEST_STORAGE_KEY,
  USER_STORAGE_PREFIX,
  createEmptyState,
  type FavoriteType,
  type FavoritesApi,
  type FavoritesRequestContext,
  type FavoritesState,
  type KeyValueStorage,
  type RemoteFavorite,
} from '../src/context/favoritesController.ts'
import { getAccessTokenForUser, refreshAccessTokenForUser } from '../src/api/tokenRefresh.ts'
import { getFavoritesSyncNotice } from '../src/lib/favoritesSyncNotice.ts'
import { resolveFavoriteGuestAuthAction } from '../src/lib/favoritesAuth.ts'

type ApiMethod =
  | 'fetchFavorites'
  | 'mergeFavorites'
  | 'addFavorite'
  | 'removeFavorite'
  | 'replaceFavorites'

interface ApiCall {
  method: ApiMethod
  args: unknown[]
}

interface Gate {
  method: ApiMethod
  args: unknown[]
  resolve: () => void
  reject: (error: Error) => void
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

export function flush(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

function keyOf(item: RemoteFavorite): string {
  return `${item.type}:${item.id}`
}

function sortedKeys(items: RemoteFavorite[]): string[] {
  return items.map(keyOf).sort()
}

function createFakeApi(initial: RemoteFavorite[] = []) {
  let server = new Map<string, RemoteFavorite>()
  const resetServer = (items: RemoteFavorite[]) => {
    server = new Map()
    for (const item of items) server.set(keyOf(item), { ...item })
  }
  resetServer(initial)

  const calls: ApiCall[] = []
  const gates: Gate[] = []
  let hold = false

  const snapshot = (): RemoteFavorite[] => [...server.values()].map((item) => ({ ...item }))

  const request = (method: ApiMethod, args: unknown[], mutate: () => void): Promise<RemoteFavorite[]> => {
    calls.push({ method, args })
    if (!hold) {
      mutate()
      return Promise.resolve(snapshot())
    }
    const pending = deferred<RemoteFavorite[]>()
    gates.push({
      method,
      args,
      resolve: () => {
        mutate()
        pending.resolve(snapshot())
      },
      reject: (error) => pending.reject(error),
    })
    return pending.promise
  }

  const api: FavoritesApi = {
    fetchFavorites: () => request('fetchFavorites', [], () => {}),
    mergeFavorites: (items) =>
      request('mergeFavorites', [items], () => {
        for (const item of items) server.set(keyOf(item), { ...item })
      }),
    addFavorite: (type: FavoriteType, id: string) =>
      request('addFavorite', [type, id], () => {
        const item: RemoteFavorite = { type, id }
        server.set(keyOf(item), item)
      }),
    removeFavorite: (type: FavoriteType, id: string) =>
      request('removeFavorite', [type, id], () => {
        server.delete(`${type}:${id}`)
      }),
    replaceFavorites: (items) =>
      request('replaceFavorites', [items], () => {
        server = new Map()
        for (const item of items) server.set(keyOf(item), { ...item })
      }),
  }

  return {
    api,
    calls,
    gates,
    setHold(value: boolean) {
      hold = value
    },
    resetServer,
    serverItems: snapshot,
    methods(): ApiMethod[] {
      return calls.map((call) => call.method)
    },
  }
}

function createMemoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial))
  const storage: KeyValueStorage = {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
  return storage
}

function emptyGuestStorage(initial: Record<string, string> = {}): KeyValueStorage {
  return createMemoryStorage({
    [GUEST_STORAGE_KEY]: JSON.stringify(createEmptyState()),
    ...initial,
  })
}

function stateOf(controller: FavoritesController): FavoritesState {
  return controller.getSnapshot().state
}

test('serializes rapid add/remove of the same favorite and ends in the correct server state', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-1')
  await controller.whenIdle()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  fake.calls.length = 0
  fake.setHold(true)

  controller.toggle('team', 'team-1')
  controller.toggle('team', 'team-1')
  assert.deepEqual(stateOf(controller).teamIds, [])

  await flush()
  assert.deepEqual(fake.methods(), ['addFavorite'])
  assert.equal(fake.gates.length, 1)

  fake.gates[0].resolve()
  await flush()
  assert.deepEqual(fake.methods(), ['addFavorite', 'removeFavorite'])
  assert.equal(fake.gates.length, 2)

  fake.gates[1].resolve()
  await controller.whenIdle()

  assert.deepEqual(fake.serverItems(), [])
  assert.deepEqual(stateOf(controller).teamIds, [])
})

test('keeps rapid toggles of different favorites in order (functional updates, no lost changes)', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-1')
  await controller.whenIdle()
  fake.calls.length = 0

  controller.toggle('team', 'team-a')
  controller.toggle('team', 'team-b')
  controller.toggle('team', 'team-a')

  assert.deepEqual(stateOf(controller).teamIds, ['team-b'])
  await controller.whenIdle()

  assert.deepEqual(fake.methods(), ['addFavorite', 'addFavorite', 'removeFavorite'])
  assert.deepEqual(fake.serverItems(), [{ type: 'team', id: 'team-b' }])
  assert.deepEqual(stateOf(controller).teamIds, ['team-b'])
})

test('clearAll queued behind pending mutations leaves the server and local state empty', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-1')
  await controller.whenIdle()
  fake.calls.length = 0
  fake.setHold(true)

  controller.toggle('team', 'team-1')
  await flush()
  assert.deepEqual(fake.methods(), ['addFavorite'])

  controller.clearAll()
  assert.deepEqual(stateOf(controller), createEmptyState())

  fake.gates[0].resolve()
  await flush()
  assert.deepEqual(fake.methods(), ['addFavorite', 'replaceFavorites'])
  assert.deepEqual(fake.calls[1].args, [[]])
  assert.deepEqual(stateOf(controller), createEmptyState())

  fake.gates[1].resolve()
  await controller.whenIdle()

  assert.deepEqual(fake.serverItems(), [])
  assert.deepEqual(stateOf(controller), createEmptyState())
})

test('clearAll during the initial sync is not overwritten by the fetch response', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'remote-old' }])
  fake.setHold(true)
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-1')
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  controller.clearAll()
  assert.deepEqual(stateOf(controller), createEmptyState())

  fake.gates[0].resolve()
  await flush()

  assert.deepEqual(stateOf(controller), createEmptyState())
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'replaceFavorites'])

  fake.gates[1].resolve()
  await controller.whenIdle()

  assert.deepEqual(fake.serverItems(), [])
  assert.deepEqual(stateOf(controller), createEmptyState())
})

test('a toggle during the initial sync is merged with fetched remote favorites', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'remote-1' }])
  fake.setHold(true)
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-1')
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  controller.toggle('team', 'local-new')
  fake.gates[0].resolve()
  await flush()

  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), ['local-new', 'remote-1'])
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'addFavorite'])

  fake.gates[1].resolve()
  await controller.whenIdle()

  assert.deepEqual(sortedKeys(fake.serverItems()), ['team:local-new', 'team:remote-1'])
  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), ['local-new', 'remote-1'])
})

test('account switch never shows the previous account cache, and sign-out shows guest state', async () => {
  const storage = emptyGuestStorage({
    [USER_STORAGE_PREFIX + 'user-a']: JSON.stringify({
      teamIds: ['a-cache'],
      matchIds: [],
      playerIds: [],
      leagueIds: [],
    }),
    [USER_STORAGE_PREFIX + 'user-b']: JSON.stringify({
      teamIds: ['b-cache'],
      matchIds: [],
      playerIds: [],
      leagueIds: [],
    }),
  })
  const fake = createFakeApi([{ type: 'team', id: 'a-server' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  assert.deepEqual(stateOf(controller).teamIds, ['a-cache'])
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['a-server'])

  fake.resetServer([{ type: 'team', id: 'b-server' }])
  controller.setIdentity('user-b')
  assert.deepEqual(stateOf(controller).teamIds, ['b-cache'])
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])

  controller.setIdentity(null)
  assert.deepEqual(stateOf(controller), createEmptyState())
})

test('queued and in-flight mutations from the previous account do not touch the new account', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'a-server' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['a-server'])

  fake.calls.length = 0
  fake.setHold(true)
  controller.toggle('team', 'a-pending-1')
  controller.toggle('team', 'a-pending-2')
  await flush()
  assert.deepEqual(fake.methods(), ['addFavorite'])

  fake.setHold(false)
  fake.resetServer([{ type: 'team', id: 'b-server' }])
  controller.setIdentity('user-b')
  assert.deepEqual(stateOf(controller).teamIds, [])

  fake.gates[0].reject(new Error('aborted'))
  await flush()
  await controller.whenIdle()

  assert.deepEqual(fake.methods(), ['addFavorite', 'fetchFavorites'])
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])
  assert.deepEqual(fake.serverItems(), [{ type: 'team', id: 'b-server' }])
})

test('guest favorites are always empty and guest toggles never mutate or call API', async () => {
  const legacyGuestState: FavoritesState = {
    teamIds: ['legacy-demo-team'],
    matchIds: ['legacy-demo-match'],
    playerIds: [],
    leagueIds: [],
  }
  const storage = createMemoryStorage({
    [GUEST_STORAGE_KEY]: JSON.stringify(legacyGuestState),
  })
  const fake = createFakeApi([{ type: 'team', id: 'a-server' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  assert.deepEqual(stateOf(controller), createEmptyState())

  controller.toggle('team', 'guest-team')
  controller.toggle('match', 'guest-match')
  controller.toggle('player', 'guest-player')
  controller.clearAll()

  assert.deepEqual(stateOf(controller), createEmptyState())
  assert.equal(fake.calls.length, 0)
  // Legacy guest data is ignored rather than shown or rewritten.
  assert.equal(storage.getItem(GUEST_STORAGE_KEY), JSON.stringify(legacyGuestState))

  controller.setIdentity('user-a')
  await controller.whenIdle()

  // Login loads only the authenticated backend favorites; no guest merge/demo data.
  assert.deepEqual(fake.methods(), ['fetchFavorites'])
  assert.deepEqual(stateOf(controller).teamIds, ['a-server'])
  assert.deepEqual(stateOf(controller).matchIds, [])

  controller.setIdentity(null)
  assert.deepEqual(stateOf(controller), createEmptyState())

  fake.resetServer([{ type: 'team', id: 'b-server' }])
  fake.calls.length = 0
  controller.setIdentity('user-b')
  await controller.whenIdle()

  assert.deepEqual(fake.methods(), ['fetchFavorites'])
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])
  assert.deepEqual(stateOf(controller).matchIds, [])
})

test('empty localStorage on first login does not create demo favorites or preview guest data', async () => {
  const storage = createMemoryStorage({})
  const fake = createFakeApi([{ type: 'team', id: 'server-1' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  // Guests start with an empty personal space, never the old demo set.
  assert.deepEqual(stateOf(controller), createEmptyState())

  controller.setIdentity('user-a')
  // The account never previews demo/guest favorites as its own data.
  assert.deepEqual(stateOf(controller), createEmptyState())

  await controller.whenIdle()

  assert.deepEqual(fake.methods(), ['fetchFavorites'])
  assert.deepEqual(fake.serverItems(), [{ type: 'team', id: 'server-1' }])
  assert.deepEqual(stateOf(controller).teamIds, ['server-1'])
  assert.deepEqual(stateOf(controller).matchIds, [])
  assert.equal(storage.getItem(GUEST_STORAGE_KEY), null)
})

test('retries initial synchronization after a fetch error on focus/refresh', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'server-1' }])
  fake.setHold(true)
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  // A focus event while the first sync is still in flight must not enqueue a duplicate.
  controller.refreshFromServer()
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  fake.gates[0].reject(new Error('network'))
  await controller.whenIdle()
  assert.equal(controller.synced, false)
  assert.equal(controller.pending, 0)

  fake.setHold(false)
  controller.refreshFromServer()
  await controller.whenIdle()

  assert.equal(controller.synced, true)
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'fetchFavorites'])
  assert.deepEqual(stateOf(controller).teamIds, ['server-1'])
})

test('sign-out clears account favorites and never copies them into guest storage', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'server-1' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['server-1'])
  assert.equal(storage.getItem(GUEST_STORAGE_KEY), JSON.stringify(createEmptyState()))

  controller.setIdentity(null)
  assert.deepEqual(stateOf(controller), createEmptyState())
  assert.equal(storage.getItem(GUEST_STORAGE_KEY), JSON.stringify(createEmptyState()))

  // A different user on the same browser sees only their own backend data.
  fake.resetServer([{ type: 'team', id: 'server-2' }])
  fake.calls.length = 0
  controller.setIdentity('user-b')
  await controller.whenIdle()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])
  assert.deepEqual(stateOf(controller).teamIds, ['server-2'])
  assert.deepEqual(stateOf(controller).teamIds.includes('server-1'), false)
})

test('successful retry sync prunes old actions but keeps actions made during the retry', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'server-1' }])
  fake.setHold(true)
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await flush()
  fake.gates[0].reject(new Error('network'))
  await controller.whenIdle()
  assert.equal(controller.synced, false)

  // Action made after the failed sync; it completes before the retry starts.
  controller.toggle('team', 'old-local')
  assert.deepEqual(controller.actions.map((action) => action.seq), [1])
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'addFavorite'])
  fake.gates[1].resolve()
  await controller.whenIdle()
  assert.deepEqual(controller.actions.map((action) => action.seq), [1])

  // Retry the initial sync and make a new local change while it is in flight.
  controller.refreshFromServer()
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'addFavorite', 'fetchFavorites'])

  controller.toggle('team', 'new-local')
  assert.deepEqual(controller.actions.map((action) => action.seq), [1, 2])
  fake.gates[2].resolve()
  await flush()

  // seq 1 is accounted for by the sync checkpoint (1); seq 2 happened after it.
  assert.deepEqual(controller.actions.map((action) => action.seq), [2])
  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), [
    'new-local',
    'old-local',
    'server-1',
  ])
  assert.deepEqual(fake.methods(), [
    'fetchFavorites',
    'addFavorite',
    'fetchFavorites',
    'addFavorite',
  ])

  fake.gates[3].resolve()
  await controller.whenIdle()
  assert.deepEqual(sortedKeys(fake.serverItems()), [
    'team:new-local',
    'team:old-local',
    'team:server-1',
  ])
  assert.deepEqual(controller.actions.map((action) => action.seq), [2])
})

test('successful refresh prunes confirmed actions and keeps actions made during refresh', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'server-1' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  assert.equal(controller.synced, true)
  assert.deepEqual(controller.actions, [])

  fake.calls.length = 0
  fake.setHold(true)
  fake.resetServer([{ type: 'team', id: 'server-1' }])

  controller.refreshFromServer()
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  controller.toggle('team', 'local-during-refresh')
  assert.deepEqual(controller.actions.map((action) => action.seq), [1])

  fake.gates[0].resolve()
  await flush()
  assert.deepEqual(controller.actions.map((action) => action.seq), [1])
  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), [
    'local-during-refresh',
    'server-1',
  ])
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'addFavorite'])

  fake.gates[1].resolve()
  await controller.whenIdle()
  assert.deepEqual(sortedKeys(fake.serverItems()), [
    'team:local-during-refresh',
    'team:server-1',
  ])

  fake.calls.length = 0
  fake.setHold(false)
  controller.refreshFromServer()
  await controller.whenIdle()

  assert.deepEqual(controller.actions, [])
  assert.deepEqual(fake.methods(), ['fetchFavorites'])
  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), [
    'local-during-refresh',
    'server-1',
  ])
})

test('a failed mutation does not block subsequent queued operations', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  fake.calls.length = 0
  fake.setHold(true)

  controller.toggle('team', 'failing')
  controller.toggle('team', 'after-failure')
  await flush()
  assert.deepEqual(fake.methods(), ['addFavorite'])
  assert.equal(fake.gates.length, 1)

  fake.gates[0].reject(new Error('request failed'))
  await flush()
  assert.deepEqual(fake.methods(), ['addFavorite', 'addFavorite'])
  assert.equal(fake.gates.length, 2)

  fake.gates[1].resolve()
  await controller.whenIdle()

  assert.deepEqual(fake.serverItems(), [{ type: 'team', id: 'after-failure' }])
  // The failed optimistic add is rolled back; the next queued mutation survives.
  assert.deepEqual(stateOf(controller).teamIds, ['after-failure'])
  assert.equal(controller.pending, 0)
  assert.equal(controller.syncError, true)
})

test('cross-device refresh applies remote changes and preserves local changes made during refresh', async () => {
  const storage = emptyGuestStorage()
  const fake = createFakeApi([{ type: 'team', id: 'a-1' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['a-1'])

  fake.resetServer([{ type: 'team', id: 'remote-new' }])
  controller.refreshFromServer()
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['remote-new'])

  fake.calls.length = 0
  fake.setHold(true)
  fake.resetServer([{ type: 'team', id: 'remote-old' }])
  controller.refreshFromServer()
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  controller.toggle('team', 'local-new')
  fake.gates[0].resolve()
  await flush()

  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), ['local-new', 'remote-old'])
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'addFavorite'])

  fake.gates[1].resolve()
  await controller.whenIdle()
  assert.deepEqual(sortedKeys(fake.serverItems()), ['team:local-new', 'team:remote-old'])
  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), ['local-new', 'remote-old'])
})

test('getAccessTokenForUser rejects a delayed session that belongs to a different account', async () => {
  let release!: (value: {
    data: { session: { access_token: string; user: { id: string } } | null }
  }) => void
  const pendingSession = new Promise<{
    data: { session: { access_token: string; user: { id: string } } | null }
  }>((resolve) => {
    release = resolve
  })
  const client = {
    auth: {
      getSession: () => pendingSession,
      refreshSession: async () => ({ data: { session: null } }),
    },
  }

  const tokenPromise = getAccessTokenForUser(client, 'user-a')
  release({ data: { session: { access_token: 'token-b', user: { id: 'user-b' } } } })
  assert.equal(await tokenPromise, null)

  const matchingClient = {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'token-a', user: { id: 'user-a' } } },
      }),
      refreshSession: async () => ({ data: { session: null } }),
    },
  }
  assert.equal(await getAccessTokenForUser(matchingClient, 'user-a'), 'token-a')
})

test('a delayed token lookup for account A cannot send an operation after switching to B', async () => {
  const storage = emptyGuestStorage()
  let releaseA!: (value: string | null) => void
  const tokenA = new Promise<string | null>((resolve) => {
    releaseA = resolve
  })
  const calls: Array<{ method: string; context?: FavoritesRequestContext }> = []
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      calls.push({ method: 'fetchFavorites', context })
      return context?.identity === 'user-b' ? [{ type: 'team', id: 'b-server' }] : []
    },
    mergeFavorites: async (items, context) => {
      calls.push({ method: 'mergeFavorites', context })
      return items
    },
    addFavorite: async (_type, _id, context) => {
      calls.push({ method: 'addFavorite', context })
      return []
    },
    removeFavorite: async (_type, _id, context) => {
      calls.push({ method: 'removeFavorite', context })
      return []
    },
    replaceFavorites: async (_items, context) => {
      calls.push({ method: 'replaceFavorites', context })
      return []
    },
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: (identity) => (identity === 'user-a' ? tokenA : 'token-b'),
  })

  controller.setIdentity('user-a')
  await flush()
  assert.equal(calls.length, 0)

  controller.setIdentity('user-b')
  await controller.whenIdle()
  assert.deepEqual(calls, [
    { method: 'fetchFavorites', context: { identity: 'user-b', accessToken: 'token-b' } },
  ])
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])

  // Resolve the abandoned account-A token lookup only after the switch.
  releaseA('late-token-a')
  await flush()
  await flush()
  assert.equal(calls.length, 1)
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])
})

test('favorites operations carry the captured identity and access token on every request', async () => {
  const storage = emptyGuestStorage()
  const calls: Array<{ method: string; context?: FavoritesRequestContext }> = []
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      calls.push({ method: 'fetchFavorites', context })
      return []
    },
    mergeFavorites: async (items, context) => {
      calls.push({ method: 'mergeFavorites', context })
      return items
    },
    addFavorite: async (_type, _id, context) => {
      calls.push({ method: 'addFavorite', context })
      return []
    },
    removeFavorite: async (_type, _id, context) => {
      calls.push({ method: 'removeFavorite', context })
      return []
    },
    replaceFavorites: async (_items, context) => {
      calls.push({ method: 'replaceFavorites', context })
      return []
    },
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: async (identity) => `token-${identity}`,
  })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  controller.toggle('team', 'team-x')
  controller.clearAll()
  await controller.whenIdle()

  assert.deepEqual(calls.map((call) => call.method), [
    'fetchFavorites',
    'addFavorite',
    'replaceFavorites',
  ])
  for (const call of calls) {
    assert.deepEqual(call.context, { identity: 'user-a', accessToken: 'token-user-a' })
  }
})

test('when the expected token cannot be resolved the controller sends no request', async () => {
  const storage = emptyGuestStorage()
  const calls: Array<{ method: string; context?: FavoritesRequestContext }> = []
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      calls.push({ method: 'fetchFavorites', context })
      return []
    },
    mergeFavorites: async (items, context) => {
      calls.push({ method: 'mergeFavorites', context })
      return items
    },
    addFavorite: async (_type, _id, context) => {
      calls.push({ method: 'addFavorite', context })
      return []
    },
    removeFavorite: async (_type, _id, context) => {
      calls.push({ method: 'removeFavorite', context })
      return []
    },
    replaceFavorites: async (_items, context) => {
      calls.push({ method: 'replaceFavorites', context })
      return []
    },
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: () => null,
  })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  controller.toggle('team', 'team-x')
  await controller.whenIdle()

  assert.equal(calls.length, 0)
  assert.equal(controller.synced, false)
})

function unauthorizedError(): Error & { status: number } {
  return Object.assign(new Error('Unauthorized'), { status: 401 })
}

test('a 401 refreshes the token once for the same identity and retries the favorites request', async () => {
  const storage = emptyGuestStorage()
  const seenTokens: string[] = []
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      seenTokens.push(context?.accessToken ?? 'missing')
      if (context?.accessToken === 'token-1') throw unauthorizedError()
      return [{ type: 'team', id: 'after-refresh' }]
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const refreshIdentities: string[] = []
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: () => 'token-1',
    refreshAccessToken: async (identity) => {
      refreshIdentities.push(identity)
      return 'token-2'
    },
  })

  controller.setIdentity('user-a')
  await controller.whenIdle()

  assert.deepEqual(seenTokens, ['token-1', 'token-2'])
  assert.deepEqual(refreshIdentities, ['user-a'])
  assert.deepEqual(stateOf(controller).teamIds, ['after-refresh'])
  assert.equal(controller.synced, true)
  assert.equal(controller.syncError, false)
})

test('a repeated 401 is retried at most once and marks the sync as failed', async () => {
  const storage = emptyGuestStorage()
  const storageCalls: string[] = []
  let refreshCalls = 0
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      storageCalls.push(context?.accessToken ?? 'missing')
      throw unauthorizedError()
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: () => 'token-1',
    refreshAccessToken: async () => {
      refreshCalls += 1
      return 'token-2'
    },
  })

  controller.setIdentity('user-a')
  await controller.whenIdle()

  assert.deepEqual(storageCalls, ['token-1', 'token-2'])
  assert.equal(refreshCalls, 1)
  assert.equal(controller.synced, false)
  assert.equal(controller.syncError, true)
  assert.equal(controller.getSnapshot().syncError, true)
  assert.equal(controller.pending, 0)
})

test('logout during refresh prevents the old request from retrying or touching guest state', async () => {
  const storage = emptyGuestStorage()
  const calls: string[] = []
  let releaseRefresh!: (token: string | null) => void
  const refresh = new Promise<string | null>((resolve) => {
    releaseRefresh = resolve
  })
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      calls.push(context?.accessToken ?? 'missing')
      throw unauthorizedError()
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: () => 'token-a',
    refreshAccessToken: () => refresh,
  })

  controller.setIdentity('user-a')
  await flush()
  assert.deepEqual(calls, ['token-a'])

  controller.setIdentity(null)
  releaseRefresh('token-a-refreshed')
  await flush()
  await flush()

  assert.deepEqual(calls, ['token-a'])
  assert.deepEqual(stateOf(controller), createEmptyState())
  assert.equal(controller.getSnapshot().identity, null)
  assert.equal(controller.synced, false)
  assert.equal(controller.syncError, false)
})

test('switching A to B during refresh never sends A retry with B or touches B favorites', async () => {
  const storage = emptyGuestStorage()
  const calls: Array<{ identity?: string; token?: string }> = []
  let releaseRefresh!: (token: string | null) => void
  const refresh = new Promise<string | null>((resolve) => {
    releaseRefresh = resolve
  })
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      calls.push({ identity: context?.identity, token: context?.accessToken })
      if (context?.identity === 'user-a') throw unauthorizedError()
      return [{ type: 'team', id: 'b-server' }]
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: (identity) => (identity === 'user-a' ? 'token-a' : 'token-b'),
    refreshAccessToken: (identity) => (identity === 'user-a' ? refresh : 'unused'),
  })

  controller.setIdentity('user-a')
  await flush()
  assert.deepEqual(calls, [{ identity: 'user-a', token: 'token-a' }])

  controller.setIdentity('user-b')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])

  releaseRefresh('refreshed-token-a')
  await flush()
  await flush()

  assert.deepEqual(calls, [
    { identity: 'user-a', token: 'token-a' },
    { identity: 'user-b', token: 'token-b' },
  ])
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])
  assert.equal(controller.getSnapshot().identity, 'user-b')
  assert.equal(controller.syncError, false)
})

test('a failed optimistic mutation is rolled back after refresh fails', async () => {
  const storage = emptyGuestStorage()
  const apiCalls: string[] = []
  let refreshCalls = 0
  let failMutation = false
  const api: FavoritesApi = {
    fetchFavorites: async () => [],
    mergeFavorites: async (items) => items,
    addFavorite: async () => {
      apiCalls.push('addFavorite')
      if (failMutation) throw unauthorizedError()
      return []
    },
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: () => 'token-1',
    refreshAccessToken: async () => {
      refreshCalls += 1
      return null
    },
  })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  failMutation = true
  controller.toggle('team', 'optimistic')
  assert.deepEqual(stateOf(controller).teamIds, ['optimistic'])

  await controller.whenIdle()

  assert.deepEqual(apiCalls, ['addFavorite'])
  assert.equal(refreshCalls, 1)
  assert.deepEqual(stateOf(controller).teamIds, [])
  assert.equal(controller.actions.length, 0)
  assert.equal(controller.syncError, true)
})

test('favorites sync recovers after a network error and successful retry', async () => {
  const storage = emptyGuestStorage()
  const fail = { value: true }
  const api: FavoritesApi = {
    fetchFavorites: async () => {
      if (fail.value) throw new Error('network')
      return [{ type: 'team', id: 'recovered' }]
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({ api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  assert.equal(controller.synced, false)
  assert.equal(controller.syncError, true)

  fail.value = false
  controller.refreshFromServer()
  await controller.whenIdle()

  assert.equal(controller.synced, true)
  assert.equal(controller.syncError, false)
  assert.deepEqual(stateOf(controller).teamIds, ['recovered'])
})

test('refreshAccessTokenForUser times out a hung refreshSession', async () => {
  const client = {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'old-a', user: { id: 'user-a' } } },
      }),
      refreshSession: () => new Promise<never>(() => {}),
    },
  }
  const started = Date.now()
  const token = await refreshAccessTokenForUser(client, 'user-a', 15)
  assert.equal(token, null)
  assert.ok(Date.now() - started < 1000)
})

test('timeout of refresh marks sync error and releases the Favorites queue', async () => {
  const storage = emptyGuestStorage()
  let failFetch = true
  const client = {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'token-1', user: { id: 'user-a' } } },
      }),
      refreshSession: () => new Promise<never>(() => {}),
    },
  }
  const api: FavoritesApi = {
    fetchFavorites: async () => {
      if (failFetch) throw unauthorizedError()
      return [{ type: 'team', id: 'recovered-after-timeout' }]
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: (identity) => getAccessTokenForUser(client, identity),
    refreshAccessToken: (identity) => refreshAccessTokenForUser(client, identity, 15),
  })

  controller.setIdentity('user-a')
  await controller.whenIdle()

  assert.equal(controller.synced, false)
  assert.equal(controller.syncError, true)
  assert.equal(controller.pending, 0)

  failFetch = false
  controller.refreshFromServer()
  await controller.whenIdle()

  assert.equal(controller.synced, true)
  assert.equal(controller.syncError, false)
  assert.deepEqual(stateOf(controller).teamIds, ['recovered-after-timeout'])
})

test('logout during refresh timeout never retries the old request', async () => {
  const storage = emptyGuestStorage()
  const calls: string[] = []
  const client = {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'token-a', user: { id: 'user-a' } } },
      }),
      refreshSession: () => new Promise<never>(() => {}),
    },
  }
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      calls.push(context?.accessToken ?? 'missing')
      throw unauthorizedError()
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: (identity) => getAccessTokenForUser(client, identity),
    refreshAccessToken: (identity) => refreshAccessTokenForUser(client, identity, 20),
  })

  controller.setIdentity('user-a')
  await flush()
  controller.setIdentity(null)
  await new Promise((resolve) => setTimeout(resolve, 35))
  await flush()

  assert.deepEqual(calls, ['token-a'])
  assert.deepEqual(stateOf(controller), createEmptyState())
  assert.equal(controller.getSnapshot().identity, null)
  assert.equal(controller.syncError, false)
  assert.equal(controller.pending, 0)
})

test('switching A to B during refresh timeout never retries A with B token', async () => {
  const storage = emptyGuestStorage()
  const calls: Array<{ identity?: string; token?: string }> = []
  const clientFor = (userId: string) => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: `token-${userId}`, user: { id: userId } } },
      }),
      refreshSession: () => new Promise<never>(() => {}),
    },
  })
  const api: FavoritesApi = {
    fetchFavorites: async (context) => {
      calls.push({ identity: context?.identity, token: context?.accessToken })
      if (context?.identity === 'user-a') throw unauthorizedError()
      return [{ type: 'team', id: 'b-server' }]
    },
    mergeFavorites: async (items) => items,
    addFavorite: async () => [],
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({
    api,
    storage,
    resolveAccessToken: (identity) =>
      getAccessTokenForUser(clientFor(identity), identity),
    refreshAccessToken: (identity) =>
      refreshAccessTokenForUser(clientFor(identity), identity, 20),
  })

  controller.setIdentity('user-a')
  await flush()
  controller.setIdentity('user-b')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])

  await new Promise((resolve) => setTimeout(resolve, 35))
  await flush()

  assert.deepEqual(calls, [
    { identity: 'user-a', token: 'token-user-a' },
    { identity: 'user-b', token: 'token-user-b' },
  ])
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])
  assert.equal(controller.syncError, false)
  assert.equal(controller.pending, 0)
})

test('successful retry clears stale syncError after a failed favorite mutation', async () => {
  const storage = emptyGuestStorage()
  let failAdd = true
  const api: FavoritesApi = {
    fetchFavorites: async () => [],
    mergeFavorites: async (items) => items,
    addFavorite: async () => {
      if (failAdd) throw new Error('network')
      return [{ type: 'team', id: 'retry-team' }]
    },
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({ api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()
  assert.equal(controller.syncError, false)

  controller.toggle('team', 'retry-team')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller), createEmptyState())
  assert.equal(controller.syncError, true)
  assert.ok(getFavoritesSyncNotice(controller.getSnapshot().syncError, false))

  failAdd = false
  controller.toggle('team', 'retry-team')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['retry-team'])
  assert.equal(controller.syncError, false)
  assert.equal(getFavoritesSyncNotice(controller.getSnapshot().syncError, false), null)
})

test('unrelated successful mutation does not hide another failed operation error', async () => {
  const storage = emptyGuestStorage()
  let brokenAttempts = 0
  const api: FavoritesApi = {
    fetchFavorites: async () => [],
    mergeFavorites: async (items) => items,
    addFavorite: async (_type, id) => {
      if (id === 'broken-team' && brokenAttempts === 0) {
        brokenAttempts += 1
        throw new Error('network')
      }
      return []
    },
    removeFavorite: async () => [],
    replaceFavorites: async () => [],
  }
  const controller = new FavoritesController({ api, storage })

  controller.setIdentity('user-a')
  await controller.whenIdle()

  controller.toggle('team', 'broken-team')
  await controller.whenIdle()
  assert.equal(controller.syncError, true)
  assert.deepEqual(stateOf(controller), createEmptyState())

  controller.toggle('team', 'healthy-team')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['healthy-team'])
  assert.equal(controller.syncError, true)

  controller.toggle('team', 'broken-team')
  await controller.whenIdle()
  assert.deepEqual(stateOf(controller).teamIds, ['healthy-team', 'broken-team'])
  assert.equal(controller.syncError, false)
})

test('guest favorite action is unavailable instead of prompting when auth is not configured', () => {
  assert.equal(resolveFavoriteGuestAuthAction(true, false), 'allow')
  assert.equal(resolveFavoriteGuestAuthAction(true, true), 'allow')
  assert.equal(resolveFavoriteGuestAuthAction(false, true), 'prompt')
  assert.equal(resolveFavoriteGuestAuthAction(false, false), 'unavailable')
})
