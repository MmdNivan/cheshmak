// ─── ذخیره‌سازی وب: IndexedDB برای state/بکاپ، localStorage برای تنظیمات و اسرار ─

import type { LoggerPort } from '../../core/ports/logger'
import type { ConfigStore, KeyValueStore, SecretStore } from '../../core/ports/storage'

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
    async get(key) {
      try {
        return localStorage.getItem(key)
      } catch (e) {
        logger?.warn('خواندن از localStorage شکست خورد', e)
        return null
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(key, value)
      } catch (e) {
        logger?.warn('نوشتن در localStorage شکست خورد', e)
      }
    },
    async remove(key) {
      try {
        localStorage.removeItem(key)
      } catch (e) {
        logger?.warn('حذف از localStorage شکست خورد', e)
      }
    },
  }
}

/**
 * در محیط مرورگر دسترسی مستقیم به Keystore سیستم‌عامل وجود ندارد؛
 * قرارداد SecretStore از ConfigStore جدا شده است تا در Capacitor به ذخیره‌سازی امن مبتنی بر Android Keystore وصل شود.
 */
export function createWebSecretStore(logger?: LoggerPort): SecretStore {
  return {
    async get(key) {
      try {
        return localStorage.getItem(key)
      } catch (e) {
        logger?.warn('خواندن کلید محرمانه از localStorage شکست خورد', e)
        return null
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(key, value)
      } catch (e) {
        logger?.warn('نوشتن کلید محرمانه در localStorage شکست خورد', e)
      }
    },
    async remove(key) {
      try {
        localStorage.removeItem(key)
      } catch (e) {
        logger?.warn('حذف کلید محرمانه از localStorage شکست خورد', e)
      }
    },
  }
}
