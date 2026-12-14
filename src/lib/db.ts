// ─── ذخیره‌سازی محلی در IndexedDB ─────────────────────────────────────────────
// همه‌ی داده یک رکورد است؛ ساده و برای همگام‌سازی آماده.
// نام دیتابیس « cheshmak » است؛ در اولین اجرا داده‌ی دیتابیس قدیمی « yadsar »
// به‌صورت خودکار کپی می‌شود تا تغییر نام برنامه چیزی را گم نکند.

const DB_NAME = 'cheshmak'
/** نام قبلی؛ فقط برای مهاجرت یک‌باره‌ی داده */
const LEGACY_DB_NAME = 'yadsar'
const STORE = 'kv'
const KEY = 'state'

function openDb(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function withStore<T>(name: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb(name)
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => db.close()
  })
}

/**
 * مهاجرت یک‌باره: اگر دیتابیس قدیمی « yadsar » داده دارد و جدیدی خالی است،
 * همان JSON برمی‌گردد تا initStore آن را با نام جدید ذخیره کند.
 */
export async function migrateLegacyState(): Promise<string | undefined> {
  try {
    const fresh = await withStore(DB_NAME, 'readonly', (s) => s.get(KEY) as IDBRequest<string | undefined>)
    if (fresh) return undefined // داده‌ی جدید هست؛ کاری لازم نیست
    const legacy = await withStore(LEGACY_DB_NAME, 'readonly', (s) => s.get(KEY) as IDBRequest<string | undefined>)
    return legacy ?? undefined
  } catch {
    return undefined // مهاجرت شکست خورد؛ از صفر شروع می‌شود
  }
}

export const loadState = (): Promise<string | undefined> => withStore(DB_NAME, 'readonly', (s) => s.get(KEY) as IDBRequest<string | undefined>)

export async function saveState(json: string): Promise<void> {
  await withStore(DB_NAME, 'readwrite', (s) => s.put(json, KEY))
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
