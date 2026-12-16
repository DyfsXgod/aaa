import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FavoritesController,
  GUEST_STORAGE_KEY,
  USER_STORAGE_PREFIX,
  createEmptyState,
  type FavoriteType,
  type FavoritesApi,
  type FavoritesState,
  type KeyValueStorage,
  type RemoteFavorite,
} from '../src/context/favoritesController.ts'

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

test('preserves guest favorites on first login and keeps accounts isolated', async () => {
  const storage = createMemoryStorage({
    [GUEST_STORAGE_KEY]: JSON.stringify({
      teamIds: ['guest-1'],
      matchIds: ['guest-match'],
      playerIds: [],
      leagueIds: [],
    }),
  })
  const fake = createFakeApi([{ type: 'team', id: 'a-server' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.toggle('team', 'guest-2')
  assert.deepEqual(stateOf(controller).teamIds, ['guest-1', 'guest-2'])
  assert.equal(fake.calls.length, 0)

  controller.setIdentity('user-a')
  await controller.whenIdle()

  assert.deepEqual(fake.methods(), ['fetchFavorites', 'mergeFavorites'])
  const mergedArg = fake.calls[1].args[0] as RemoteFavorite[]
  assert.deepEqual(sortedKeys(mergedArg), [
    'match:guest-match',
    'team:a-server',
    'team:guest-1',
    'team:guest-2',
  ])
  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), ['a-server', 'guest-1', 'guest-2'])
  assert.deepEqual(stateOf(controller).matchIds, ['guest-match'])
  assert.deepEqual(sortedKeys(fake.serverItems()), [
    'match:guest-match',
    'team:a-server',
    'team:guest-1',
    'team:guest-2',
  ])

  // Guest favorites are claimed by the first account and cleared for guests.
  const guestRaw = storage.getItem(GUEST_STORAGE_KEY)
  assert.ok(guestRaw !== null)
  assert.deepEqual(JSON.parse(guestRaw) as FavoritesState, createEmptyState())

  controller.setIdentity(null)
  assert.deepEqual(stateOf(controller), createEmptyState())

  // A second account on the same browser does not inherit the first account's data.
  fake.resetServer([{ type: 'team', id: 'b-server' }])
  fake.calls.length = 0
  controller.setIdentity('user-b')
  await controller.whenIdle()

  assert.deepEqual(fake.methods(), ['fetchFavorites'])
  assert.deepEqual(stateOf(controller).teamIds, ['b-server'])
  assert.deepEqual(stateOf(controller).matchIds, [])
})

test('empty localStorage on first login does not merge demo favorites into the account', async () => {
  const storage = createMemoryStorage({})
  const fake = createFakeApi([{ type: 'team', id: 'server-1' }])
  const controller = new FavoritesController({ api: fake.api, storage })

  // Guests still see the built-in demo set before they sign in.
  assert.deepEqual(stateOf(controller).teamIds, ['arsenal', 'real-madrid', 'psg'])
  assert.equal(storage.getItem(GUEST_STORAGE_KEY), null)

  controller.setIdentity('user-a')
  // The account never previews demo favorites as its own data.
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

test('mergeFavorites failure keeps guest favorites for a later retry', async () => {
  const guestState: FavoritesState = {
    teamIds: ['guest-1'],
    matchIds: [],
    playerIds: [],
    leagueIds: [],
  }
  const storage = createMemoryStorage({
    [GUEST_STORAGE_KEY]: JSON.stringify(guestState),
  })
  const fake = createFakeApi([{ type: 'team', id: 'server-1' }])
  fake.setHold(true)
  const controller = new FavoritesController({ api: fake.api, storage })

  controller.setIdentity('user-a')
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites'])

  fake.gates[0].resolve()
  await flush()
  assert.deepEqual(fake.methods(), ['fetchFavorites', 'mergeFavorites'])

  fake.gates[1].reject(new Error('merge failed'))
  await controller.whenIdle()

  assert.equal(controller.synced, false)
  assert.deepEqual(stateOf(controller).teamIds, ['guest-1'])
  assert.deepEqual(
    JSON.parse(storage.getItem(GUEST_STORAGE_KEY)!) as FavoritesState,
    guestState,
  )

  fake.setHold(false)
  controller.refreshFromServer()
  await controller.whenIdle()

  assert.equal(controller.synced, true)
  assert.deepEqual(fake.methods(), [
    'fetchFavorites',
    'mergeFavorites',
    'fetchFavorites',
    'mergeFavorites',
  ])
  assert.deepEqual(stateOf(controller).teamIds.slice().sort(), ['guest-1', 'server-1'])
  assert.deepEqual(
    JSON.parse(storage.getItem(GUEST_STORAGE_KEY)!) as FavoritesState,
    createEmptyState(),
  )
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
  assert.deepEqual(stateOf(controller).teamIds, ['failing', 'after-failure'])
  assert.equal(controller.pending, 0)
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
