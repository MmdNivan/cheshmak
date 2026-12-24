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
  /** فقط برای تست: اعمال تغییرات معلق و اجرای oncomplete ( commit موفق ) */
  complete(): void
}

function createFakeIndexedDB() {
  const data = new Map<string, string>()
  let closeCount = 0
  let nextTxHook: ((tx: FakeTx, req: FakeReq<unknown>, op: () => void) => void) | null = null
  let throwOnTransaction: Error | null = null

  // مدل واقعی‌تر تراکنش: تغییرات در pending می‌مانند و فقط با complete() روی data اعمال می‌شوند.
  // abort() آن‌ها را دور می‌ریزد ( rollback )، درست مثل IndexedDB واقعی.
  const fakeDb = {
    close: vi.fn(() => { closeCount++ }),
    createObjectStore: vi.fn(),
    onversionchange: null as ((ev?: unknown) => void) | null,
    objectStoreNames: { contains: () => true },
    transaction: vi.fn(() => {
      if (throwOnTransaction) throw throwOnTransaction
      let tx!: FakeTx
      const pending = new Map<string, string | undefined>()
      const commit = () => {
        for (const [k, v] of pending) {
          if (v === undefined) data.delete(k)
          else data.set(k, v)
        }
      }
      const request = <T>(run: () => { result: T; apply: () => void }): FakeReq<T> => {
        const req: FakeReq<T> = { result: undefined as T, error: null, onsuccess: null, onerror: null }
        queueMicrotask(() => {
          const op = () => {
            const { result, apply } = run()
            req.result = result
            apply()
            req.onsuccess?.()
          }
          if (nextTxHook) {
            const hook = nextTxHook
            nextTxHook = null
            hook(tx, req as FakeReq<unknown>, op)
          } else {
            op()
            // مسیر عادی: تراکنش commit می‌شود و بعد oncomplete اجرا می‌شود
            commit()
            tx.oncomplete?.()
          }
        })
        return req
      }
      const objStore = {
        get: (key: string) => request<string | undefined>(() => ({ result: data.get(key), apply: () => {} })),
        put: (value: string, key: string) =>
          request<IDBValidKey>(() => {
            pending.set(key, value)
            return { result: key, apply: () => {} }
          }),
        delete: (key: string) =>
          request<undefined>(() => {
            pending.set(key, undefined)
            return { result: undefined, apply: () => {} }
          }),
      }
      tx = {
        error: null,
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore: () => objStore as unknown as IDBObjectStore,
        // فقط برای تست: شبیه‌سازی commit موفق تراکنش
        complete: () => {
          commit()
          tx.oncomplete?.()
        },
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
    get versionChangeHandler(): ((ev: IDBVersionChangeEvent) => unknown) | null {
      return fakeDb.onversionchange as ((ev: IDBVersionChangeEvent) => unknown) | null
    },
    abortAfterReqSuccess(err: Error) {
      nextTxHook = (tx, _req, run) => {
        run() // req.onsuccess اجرا می‌شود ولی commit نمی‌شود: تغییرات rollback می‌شوند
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
    expect(idb.data.get('state')).toBeUndefined()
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

  it('closes the connection on versionchange so another tab can upgrade the database', async () => {
    const idb = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', { open: idb.open })

    const kv = createWebKeyValueStore()
    await kv.set('state', 'v')
    expect(idb.versionChangeHandler).toBeTypeOf('function')

    // یک تب دیگر می‌خواهد دیتابیس را upgrade کند؛ اتصال ما باید بسته شود
    idb.versionChangeHandler!({} as IDBVersionChangeEvent)
    expect(idb.closeCount).toBeGreaterThan(0)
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
