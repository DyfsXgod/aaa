export interface PendingStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
  readItem?(key: string): PendingStorageReadResult
  listKeys?(): string[]
}

export type PendingStorageReadResult =
  | { status: 'found'; value: string }
  | { status: 'missing' }
  | { status: 'error' }

export type PendingStorageMode = 'localStorage' | 'sessionStorage' | 'memory'

export interface ResilientPendingStorage {
  storage: PendingStorageLike
  getMode(): PendingStorageMode
}

interface StorageDriver {
  mode: Exclude<PendingStorageMode, 'memory'>
  storage: PendingStorageLike
}

const PROBE_KEY = '__footly_pending_storage_probe__'

function probeStorage(
  getter: () => PendingStorageLike | null | undefined,
  mode: StorageDriver['mode'],
): StorageDriver | null {
  try {
    const storage = getter()
    if (!storage) return null
    const previous = storage.getItem(PROBE_KEY)
    storage.setItem(PROBE_KEY, 'ok')
    if (storage.getItem(PROBE_KEY) !== 'ok') return null
    storage.removeItem(PROBE_KEY)
    if (previous !== null) storage.setItem(PROBE_KEY, previous)
    return { mode, storage }
  } catch {
    return null
  }
}

/**
 * Creates a storage adapter that probes localStorage and sessionStorage with
 * real get/set/remove operations, falls back to sessionStorage and finally to
 * an in-memory map. Reads/writes are mirrored to memory so a driver failure
 * after initialization never turns a previously known pending record into a
 * false "missing" result.
 */
export function createResilientPendingStorage(
  getLocalStorage: () => PendingStorageLike | null | undefined,
  getSessionStorage: () => PendingStorageLike | null | undefined,
): ResilientPendingStorage {
  const memoryData = new Map<string, string>()
  const memoryStorage: PendingStorageLike = {
    getItem: (key) => (memoryData.has(key) ? memoryData.get(key)! : null),
    setItem: (key, value) => {
      memoryData.set(key, value)
    },
    removeItem: (key) => {
      memoryData.delete(key)
    },
    listKeys: () => Array.from(memoryData.keys()),
  }

  const drivers: Array<{ mode: PendingStorageMode; storage: PendingStorageLike }> = []
  const local = probeStorage(getLocalStorage, 'localStorage')
  if (local) drivers.push(local)
  const session = probeStorage(getSessionStorage, 'sessionStorage')
  if (session) drivers.push(session)
  drivers.push({ mode: 'memory', storage: memoryStorage })

  let activeIndex = 0
  type DirtyOperation =
    | { type: 'set'; value: string }
    | { type: 'remove' }
  const dirty = new Map<number, Map<string, DirtyOperation>>()

  const markDirty = (
    index: number,
    key: string,
    operation: DirtyOperation,
  ): void => {
    const operations = dirty.get(index) ?? new Map<string, DirtyOperation>()
    operations.set(key, operation)
    dirty.set(index, operations)
  }

  const clearDirty = (index: number, key: string): void => {
    const operations = dirty.get(index)
    if (!operations) return
    operations.delete(key)
    if (operations.size === 0) dirty.delete(index)
  }

  const applyDirty = (
    index: number,
    key: string,
  ): 'none' | 'applied' | 'failed' => {
    const operations = dirty.get(index)
    const operation = operations?.get(key)
    if (!operations || !operation) return 'none'
    try {
      if (operation.type === 'set') {
        drivers[index].storage.setItem(key, operation.value)
      } else {
        drivers[index].storage.removeItem(key)
      }
      operations.delete(key)
      if (operations.size === 0) dirty.delete(index)
      return 'applied'
    } catch {
      return 'failed'
    }
  }

  const chooseActiveAfter = (success: boolean[]): void => {
    if (success[activeIndex]) return
    const nextWorking = success.findIndex(Boolean)
    activeIndex = nextWorking >= 0 ? nextWorking : drivers.length - 1
  }

  const syncAllDrivers = (key: string, value: string): void => {
    memoryData.set(key, value)
    const success: boolean[] = []
    for (let index = 0; index < drivers.length; index += 1) {
      try {
        drivers[index].storage.setItem(key, value)
        success[index] = true
        clearDirty(index, key)
      } catch {
        success[index] = false
        markDirty(index, key, { type: 'set', value })
      }
    }
    chooseActiveAfter(success)
  }

  const clearMirrorDrivers = (key: string, keeperIndex: number): void => {
    memoryData.delete(key)
    for (let index = 0; index < drivers.length; index += 1) {
      if (index === keeperIndex) continue
      try {
        drivers[index].storage.removeItem(key)
        clearDirty(index, key)
      } catch {
        markDirty(index, key, { type: 'remove' })
      }
    }
  }

  const readItem = (key: string): PendingStorageReadResult => {
    let readFailed = false
    const startedOnMemory = drivers[activeIndex]?.mode === 'memory'
    for (let index = 0; index < drivers.length; index += 1) {
      const driver = drivers[index]
      if (driver.mode === 'memory' && readFailed && !startedOnMemory) {
        // Memory keeps the last known record for this tab, but after a failed
        // persistent read it is not proof that the storage value is present.
        continue
      }
      const applied = applyDirty(index, key)
      if (applied === 'failed') {
        readFailed = true
        continue
      }
      try {
        const value = driver.storage.getItem(key)
        if (value !== null) {
          const previous = memoryData.get(key)
          activeIndex = index
          memoryData.set(key, value)
          if (readFailed || previous !== value) syncAllDrivers(key, value)
          return { status: 'found', value }
        }
        if (!readFailed) {
          // A healthy highest-priority driver confirmed absence. Discard stale
          // mirrors without inventing a missing record from an error path.
          activeIndex = index
          clearMirrorDrivers(key, index)
          return { status: 'missing' }
        }
        // Null from a fallback after an earlier read error is ambiguous.
      } catch {
        readFailed = true
      }
    }
    // Preserve last known data in memoryData, but report the read as an error
    // so callers never treat it as confirmed deletion.
    return { status: 'error' }
  }

  const storage: PendingStorageLike = {
    readItem,
    getItem(key) {
      const result = readItem(key)
      return result.status === 'found' ? result.value : null
    },
    listKeys() {
      const keys = new Set<string>()
      for (let index = 0; index < drivers.length; index += 1) {
        const driver = drivers[index]
        try {
          if (typeof driver.storage.listKeys === 'function') {
            for (const key of driver.storage.listKeys()) keys.add(key)
            continue
          }
          const candidate = driver.storage as unknown as {
            length?: unknown
            key?: unknown
          }
          if (
            typeof candidate.length === 'number' &&
            typeof candidate.key === 'function'
          ) {
            for (let item = 0; item < candidate.length; item += 1) {
              const key = (candidate.key as (index: number) => string | null)(item)
              if (typeof key === 'string') keys.add(key)
            }
          }
        } catch {
          // This driver is unavailable; continue with remaining drivers.
        }
      }
      return Array.from(keys)
    },
    setItem(key, value) {
      memoryData.set(key, value)
      const success: boolean[] = []
      for (let index = 0; index < drivers.length; index += 1) {
        try {
          drivers[index].storage.setItem(key, value)
          success[index] = true
          clearDirty(index, key)
        } catch {
          success[index] = false
          markDirty(index, key, { type: 'set', value })
        }
      }
      chooseActiveAfter(success)
      memoryData.set(key, value)
    },
    removeItem(key) {
      memoryData.delete(key)
      const success: boolean[] = []
      for (let index = 0; index < drivers.length; index += 1) {
        try {
          drivers[index].storage.removeItem(key)
          success[index] = true
          clearDirty(index, key)
        } catch {
          success[index] = false
          markDirty(index, key, { type: 'remove' })
        }
      }
      chooseActiveAfter(success)
      memoryData.delete(key)
    },
  }

  return {
    storage,
    getMode: () => drivers[activeIndex]?.mode ?? 'memory',
  }
}
