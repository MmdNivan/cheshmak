// ─── ذخیره‌سازی محلی در IndexedDB ─────────────────────────────────────────────
// همه‌ی داده یک رکورد است؛ ساده و برای همگام‌سازی آماده.

const DB_NAME = 'cheshmak'
const STORE = 'kv'
const KEY = 'state'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => db.close()
  })
}

export const loadState = (): Promise<string | undefined> => withStore('readonly', (s) => s.get(KEY) as IDBRequest<string | undefined>)

export async function saveState(json: string): Promise<void> {
  await withStore('readwrite', (s) => s.put(json, KEY))
}

/** کپی پشتیبان روی حافظه‌ی مرورگر؛ اگر IndexedDB شکست خورد از اینجا برمی‌گردیم */
export function saveBackup(json: string): void {
  try {
    localStorage.setItem(`${DB_NAME}:backup`, json)
  } catch {
    /* حافظه پر یا در دسترس نیست */
  }
}

export function readBackup(): string | null {
  try {
    return localStorage.getItem(`${DB_NAME}:backup`)
  } catch {
    return null
  }
}
