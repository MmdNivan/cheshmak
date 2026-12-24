// ─── ذخیره‌سازی وب: IndexedDB برای state/بکاپ، localStorage برای تنظیمات و اسرار ─

import { StorageError } from '../../core/errors'
import type { LoggerPort } from '../../core/ports/logger'
import type { ConfigStore, KeyValueStore, SecretStore } from '../../core/ports/storage'

export function createWebKeyValueStore(
  dbName = 'cheshmak',
  storeName = 'kv',
): KeyValueStore {
  const openDb = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(storeName)) {
          req.result.createObjectStore(storeName)
        }
      }
      req.onsuccess = () => {
        // اگر تب/نسخه‌ی دیگری بخواهد دیتابیس را upgrade کند، اتصال ما نباید مانع شود
        req.result.onversionchange = () => req.result.close()
        resolve(req.result)
      }
      req.onerror = () => reject(req.error ?? new Error('خطا در باز کردن IndexedDB'))
    })

  async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDb()
    return new Promise<T>((resolve, reject) => {
      let tx: IDBTransaction
      try {
        tx = db.transaction(storeName, mode)
      } catch (e) {
        db.close()
        reject(e)
        return
      }

      let settled = false
      let value: T
      let reqError: Error | null = null

      const fail = (err: unknown) => {
        if (settled) return
        settled = true
        try { db.close() } catch { /* اتصال قبلاً بسته شده */ }
        reject(err instanceof Error ? err : new Error('تراکنش IndexedDB شکست خورد'))
      }

      tx.oncomplete = () => {
        if (settled) return
        settled = true
        try { db.close() } catch { /* اتصال قبلاً بسته شده */ }
        resolve(value)
      }
      tx.onerror = () => fail(tx.error ?? reqError ?? new Error('خطا در تراکنش IndexedDB'))
      tx.onabort = () => fail(tx.error ?? reqError ?? new Error('تراکنش IndexedDB لغو شد'))

      try {
        const req = fn(tx.objectStore(storeName))
        req.onsuccess = () => {
          value = req.result
        }
        req.onerror = () => {
          reqError = req.error ?? new Error('خطا در درخواست IndexedDB')
          fail(reqError)
        }
      } catch (e) {
        fail(e)
      }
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
        throw new StorageError('خواندن از localStorage شکست خورد', { cause: e })
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(key, value)
      } catch (e) {
        logger?.warn('نوشتن در localStorage شکست خورد', e)
        throw new StorageError('نوشتن در localStorage شکست خورد', { cause: e })
      }
    },
    async remove(key) {
      try {
        localStorage.removeItem(key)
      } catch (e) {
        logger?.warn('حذف از localStorage شکست خورد', e)
        throw new StorageError('حذف از localStorage شکست خورد', { cause: e })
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
        throw new StorageError('خواندن کلید محرمانه از localStorage شکست خورد', { cause: e })
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(key, value)
      } catch (e) {
        logger?.warn('نوشتن کلید محرمانه در localStorage شکست خورد', e)
        throw new StorageError('نوشتن کلید محرمانه در localStorage شکست خورد', { cause: e })
      }
    },
    async remove(key) {
      try {
        localStorage.removeItem(key)
      } catch (e) {
        logger?.warn('حذف کلید محرمانه از localStorage شکست خورد', e)
        throw new StorageError('حذف کلید محرمانه از localStorage شکست خورد', { cause: e })
      }
    },
  }
}
