import { afterEach, describe, expect, it, vi } from 'vitest'
import { StorageError } from '../../core/errors'
import { createWebConfigStore, createWebKeyValueStore, createWebSecretStore } from './storage.web'

type FakeReq<T> = { result: T; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null }
type FakeTx = {
  error: Error | null
  oncomplete: (() => void) | null
  onerror: (() => void) | null
  onabort: (() => void) | null
  objectStore: () => IDBObjectStore
}

function createFakeIndexedDB() {
  const data = new Map<string, string>()
  let closeCount = 0
  let nextTxHook: ((tx: FakeTx, req: FakeReq<unknown>, op: () => void) => void) | null = null
  let throwOnTransaction: Error | null = null

  const fakeDb = {
    close: vi.fn(() => { closeCount++ }),
    createObjectStore: vi.fn(),
    objectStoreNames: { contains: () => true },
    transaction: vi.fn(() => {
      if (throwOnTransaction) throw throwOnTransaction
      let tx!: FakeTx
      const objStore = {
        get(key: string) {
          const req: FakeReq<string | undefined> = { result: undefined, error: null, onsuccess: null, onerror: null }
          queueMicrotask(() => {
            const run = () => {
              req.result = data.get(key)
              req.onsuccess?.()
            }
            if (nextTxHook) {
              const hook = nextTxHook
              nextTxHook = null
              hook(tx, req as FakeReq<unknown>, run)
            } else {
              run()
              tx.oncomplete?.()
            }
          })
          return req
        },
        put(value: string, key: string) {
          const req: FakeReq<IDBValidKey> = { result: key, error: null, onsuccess: null, onerror: null }
          queueMicrotask(() => {
            const run = () => {
              data.set(key, value)
              req.onsuccess?.()
            }
            if (nextTxHook) {
              const hook = nextTxHook
              nextTxHook = null
              hook(tx, req as FakeReq<unknown>, run)
            } else {
              run()
              tx.oncomplete?.()
            }
          })
          return req
        },
        delete(key: string) {
          const req: FakeReq<undefined> = { result: undefined, error: null, onsuccess: null, onerror: null }
          queueMicrotask(() => {
            const run = () => {
              data.delete(key)
              req.onsuccess?.()
            }
            if (nextTxHook) {
              const hook = nextTxHook
              nextTxHook = null
              hook(tx, req as FakeReq<unknown>, run)
            } else {
              run()
              tx.oncomplete?.()
            }
          })
          return req
        },
      }
      tx = {
        error: null,
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore: () => objStore as unknown as IDBObjectStore,
      }
      return tx
    }),
  } as unknown as IDBDatabase

  const open = vi.fn(() => {
    const req: FakeReq<IDBDatabase> = { result: fakeDb, error: null, onsuccess: null, onerror: null }
    queueMicrotask(() => req.onsuccess?.())
    return req
  })

  return {
    data,
    open,
    get closeCount() { return closeCount },
    abortAfterReqSuccess(err: Error) {
      nextTxHook = (tx, _req, run) => {
        run() // req.onsuccess اجرا می‌شود ولی commit تراکنش abort می‌شود
        tx.error = err
        tx.onabort?.()
      }
    },
    abortBeforeReqSuccess(err: Error) {
      nextTxHook = (_tx, req) => {
        req.error = err
        req.onerror?.()
        _tx.error = err
        _tx.onabort?.()
      }
    },
    failTransactionError(err: Error) {
      nextTxHook = (tx) => {
        tx.error = err
        tx.onerror?.()
      }
    },
    failSynchronousTransaction(err: Error) {
      throwOnTransaction = err
    },
  }
}

function stubStorage(overrides: Partial<Storage> = {}) {
  const backing = new Map<string, string>()
  const mock: Storage = {
    get length() { return backing.size },
    clear: () => backing.clear(),
    getItem: (k: string) => backing.get(k) ?? null,
    key: (i: number) => [...backing.keys()][i] ?? null,
    removeItem: (k: string) => { backing.delete(k) },
    setItem: (k: string, v: string) => { backing.set(k, v) },
    ...overrides,
  }
  vi.stubGlobal('localStorage', mock)
  return backing
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createWebKeyValueStore (IndexedDB transactions)', () => {
  it('resolves only on tx.oncomplete and closes db on success', async () => {
    const idb = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', { open: idb.open })

    const kv = createWebKeyValueStore()
    await kv.set('state', '{"ok":true}')
    expect(await kv.get('state')).toBe('{"ok":true}')
    await kv.remove('state')
    expect(await kv.get('state')).toBeUndefined()
    expect(idb.closeCount).toBe(4)
  })

  it('rejects when transaction aborts after req.onsuccess (commit failure) and closes db', async () => {
    const idb = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', { open: idb.open })

    const kv = createWebKeyValueStore()
    idb.abortAfterReqSuccess(new Error('QuotaExceededError'))

    await expect(kv.set('state', 'big')).rejects.toThrow('QuotaExceededError')
    expect(idb.data.get('state')).toBe('big')
    expect(idb.closeCount).toBe(1)
  })

  it('rejects and closes db when transaction aborts before req.onsuccess', async () => {
    const idb = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', { open: idb.open })

    const kv = createWebKeyValueStore()
    idb.abortBeforeReqSuccess(new Error('AbortBeforeSuccess'))

    await expect(kv.set('state', 'v')).rejects.toThrow('AbortBeforeSuccess')
    expect(idb.closeCount).toBe(1)
  })

  it('rejects when tx.onerror fires or db.transaction throws synchronously', async () => {
    const idb = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', { open: idb.open })

    const kv = createWebKeyValueStore()
    idb.failTransactionError(new Error('TxError'))
    await expect(kv.get('state')).rejects.toThrow('TxError')
    expect(idb.closeCount).toBe(1)

    idb.failSynchronousTransaction(new Error('SyncTxError'))
    await expect(kv.get('state')).rejects.toThrow('SyncTxError')
    expect(idb.closeCount).toBe(2)
  })
})

describe('createWebConfigStore & createWebSecretStore', () => {
  it('propagates StorageError when localStorage setItem/getItem/removeItem fail', async () => {
    const quotaErr = new Error('QuotaExceededError')
    stubStorage({
      setItem: () => { throw quotaErr },
      removeItem: () => { throw quotaErr },
    })
    const warn = vi.fn()
    const logger = { debug: vi.fn(), warn, error: vi.fn() }

    const config = createWebConfigStore(logger)
    await expect(config.set('k', 'v')).rejects.toThrow(StorageError)
    await expect(config.remove('k')).rejects.toThrow(StorageError)
    expect(warn).toHaveBeenCalledTimes(2)

    const secrets = createWebSecretStore(logger)
    await expect(secrets.set('tok', 'secret')).rejects.toThrow(StorageError)
    await expect(secrets.remove('tok')).rejects.toThrow(StorageError)
    expect(warn).toHaveBeenCalledTimes(4)
  })

  it('propagates StorageError on get failure instead of masking as missing', async () => {
    stubStorage({
      getItem: () => { throw new Error('SecurityError') },
    })
    const logger = { debug: vi.fn(), warn: vi.fn(), error: vi.fn() }

    await expect(createWebConfigStore(logger).get('k')).rejects.toThrow(StorageError)
    await expect(createWebSecretStore(logger).get('tok')).rejects.toThrow(StorageError)
  })
})
