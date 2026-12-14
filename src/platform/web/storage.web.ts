// ─── ذخیره‌سازی وب: IndexedDB برای state و localStorage برای تنظیمات دستگاه ───

import type { ConfigStore, KeyValueStore } from '../../core/ports/storage'
import type { LoggerPort } from '../../core/ports/logger'

export function createWebKeyValueStore(
  dbName = 'cheshmak',
  storeName = 'kv',
): KeyValueStore {
  const openDb = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(storeName)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })

  async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDb()
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      const req = fn(tx.objectStore(storeName))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      tx.oncomplete = () => db.close()
    })
  }

  return {
    get: (key) => withStore<string | undefined>('readonly', (s) => s.get(key) as IDBRequest<string | undefined>),
    async set(key, value) {
      await withStore('readwrite', (s) => s.put(value, key))
    },
    async remove(key) {
      await withStore('readwrite', (s) => s.delete(key))
    },
  }
}

export function createWebConfigStore(logger?: LoggerPort): ConfigStore {
  return {
    get(key) {
      try {
        return localStorage.getItem(key)
      } catch (e) {
        logger?.warn('خواندن از localStorage شکست خورد', e)
        return null
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, value)
      } catch (e) {
        logger?.warn('نوشتن در localStorage شکست خورد', e)
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key)
      } catch (e) {
        logger?.warn('حذف از localStorage شکست خورد', e)
      }
    },
  }
}
