// ─── ساخت اسکرین‌شات‌های README در نمای موبایل ────────────────────────────────
// اجرا: npm run dev  (پورت 5173) سپس  node scripts/screenshots.mjs
// از Chrome نصب‌شده‌ی سیستم استفاده می‌کند؛ خروجی: docs/screenshots/*.png

import puppeteer from 'puppeteer-core'
import { mkdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'docs', 'screenshots')
mkdirSync(OUT, { recursive: true })

const URL_BASE = 'http://localhost:5173/'
const W = 390
const H = 844 // نمای موبایل

// Chrome سیستم: Edge یا Chrome
const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
]

/** تبدیل میلادی به ISO جلالی — همان منطق برنامه (Intl مرورگر) */
function isoFromDate(d) {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(d)
  const get = (t) => Number(parts.find((p) => p.type === t)?.value)
  return `${get('year')}-${String(get('month')).padStart(2, '0')}-${String(get('day')).padStart(2, '0')}`
}

const now = new Date()
const TODAY = isoFromDate(now)
/** n روز بعد/قبل از امروز — مستقیم از Date میلادی، پس تبدیل دقیق است */
const plus = (n) => isoFromDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n))

// ─── داده‌ی نمونه: یک روز واقعی و پر ────────────────────────────────────────
let seq = 0
const uid = () => `demo${String(++seq).padStart(3, '0')}`
const t = Date.now()

const L_WORK = uid()
const L_PERSONAL = uid()
const L_SHOP = uid()

const state = {
  schemaVersion: 1,
  lists: [
    { id: 'inbox', name: 'پیش‌فرض', color: '#8d8d8d', sortOrder: 0, createdAt: t, updatedAt: t, deleted: false },
    { id: L_WORK, name: 'کار', color: '#0090ff', sortOrder: 1, createdAt: t, updatedAt: t, deleted: false },
    { id: L_PERSONAL, name: 'شخصی', color: '#46a758', sortOrder: 2, createdAt: t, updatedAt: t, deleted: false },
    { id: L_SHOP, name: 'خرید', color: '#f76b15', sortOrder: 3, createdAt: t, updatedAt: t, deleted: false },
  ],
  tasks: [
    // امروز
    { id: uid(), title: 'جمع‌بندی گزارش ماهانه', note: 'اعداد فروش آبان را با نمودار اضافه کن', listId: L_WORK, priority: 3, dueDate: TODAY, dueTime: '09:30', done: false, subtasks: [{ id: uid(), title: 'خواندن اعداد فروش', done: true }, { id: uid(), title: 'نوشتن خلاصه', done: false }], createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), title: 'جواب به ایمیل‌ها', listId: L_WORK, priority: 1, dueDate: TODAY, dueTime: '11:00', done: false, subtasks: [], createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), title: 'تمرین ریاضی — فصل ۴', listId: L_PERSONAL, priority: 2, dueDate: TODAY, dueTime: '18:30', done: true, completedAt: t - 3600_000, subtasks: [], createdAt: t, updatedAt: t, deleted: false },
    // فردا و آینده
    { id: uid(), title: 'جلسه‌ی پروژه‌ی پایانی', listId: L_PERSONAL, priority: 2, dueDate: plus(1), dueTime: '10:00', done: false, subtasks: [], createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), title: 'خرید هفتگی', listId: L_SHOP, priority: 0, dueDate: plus(2), done: false, subtasks: [{ id: uid(), title: 'میوه', done: false }, { id: uid(), title: 'نان', done: false }], createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), title: 'تمدید اشتراک کتابخانه', listId: L_PERSONAL, priority: 1, dueDate: plus(5), done: false, subtasks: [], createdAt: t, updatedAt: t, deleted: false },
    // تکرارشونده
    { id: uid(), title: 'ورزش صبحگاهی', listId: L_PERSONAL, priority: 0, done: false, recurrence: { unit: 'day', interval: 1 }, recBase: TODAY, subtasks: [], createdAt: t, updatedAt: t, deleted: false },
  ],
  habits: [
    { id: uid(), name: 'مطالعه‌ی کتاب', icon: 'BookOpen', color: '#8e4ec6', targetPerWeek: 7, weekdays: undefined, perDay: undefined, startDate: plus(-12), endDate: undefined, reminderTime: '22:00', archived: false, createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), name: '۸ لیوان آب', icon: 'Droplets', color: '#0090ff', targetPerWeek: 7, perDay: 8, startDate: plus(-20), reminderTime: undefined, archived: false, createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), name: 'ورزش', icon: 'Dumbbell', color: '#e5484d', targetPerWeek: 4, weekdays: [0, 2, 4], startDate: plus(-30), reminderTime: '07:30', archived: false, createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), name: 'مدیتیشن', icon: 'Brain', color: '#46a758', targetPerWeek: 7, startDate: plus(-5), archived: false, createdAt: t, updatedAt: t, deleted: false },
  ],
  habitChecks: {},
  habitEvents: {},
  habitUndone: {},
  occasions: [
    { id: uid(), title: 'تولد داداش', date: plus(9), repeatYear: true, type: 'birthday', note: 'کادو یادت نره!', createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), title: 'سالگرد ازدواج مامان‌بابا', date: plus(3), repeatYear: true, type: 'anniversary', createdAt: t, updatedAt: t, deleted: false },
    { id: uid(), title: 'امتحان پایانی شبکه‌ها', date: plus(14), repeatYear: false, type: 'countdown', note: 'درس خوندن شروع کن 😅', createdAt: t, updatedAt: t, deleted: false },
  ],
  settings: { theme: 'dark', weekStart: 0, showCompletedToday: true },
}

// تیک‌های عادت: ۱۲ روز گذشته با پراکندگی واقعی
for (const h of state.habits) {
  state.habitChecks[h.id] = {}
  const perDay = h.perDay ? 4 : 1 // برای ۸ لیوان آب، ۴ ضربه در روز نمونه کافی است
  for (let i = 12; i >= 1; i--) {
    const day = plus(-i)
    if (h.weekdays && ![0, 2, 4].includes((now.getDay() + 1) % 7)) continue // روزهای برنامه‌ی ورزش: شنبه/دوشنبه/چهارشنبه
    if (Math.random() < 0.2) continue // بعضی روزها تیک نخورده
    state.habitChecks[h.id][day] = t - i * 86_400_000
    if (h.perDay) {
      state.habitEvents[h.id] = state.habitEvents[h.id] || {}
      state.habitEvents[h.id][day] = Array.from({ length: perDay }, (_, k) => ({ at: t - i * 86_400_000 + k * 3600_000, delta: 1 }))
    }
  }
  // امروز: مطالعه و آب تیک خورده
  if (h.name !== 'ورزش' && h.name !== 'مدیتیشن') {
    state.habitChecks[h.id][TODAY] = t - 1800_000
    if (h.perDay) state.habitEvents[h.id][TODAY] = Array.from({ length: 3 }, (_, k) => ({ at: t - 7200_000 + k * 1800_000, delta: 1 }))
  }
}

// ─── مرورگر ──────────────────────────────────────────────────────────────────
const browser = await puppeteer.launch({
  executablePath: CHROME_PATHS.find((p) => { try { return existsSync(p) } catch { return false } }),
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--lang=fa-IR'],
})

const page = await browser.newPage()
await page.setViewport({ width: W, height: H, deviceScaleFactor: 2 })
await page.evaluateOnNewDocument(() => {
  // تم تیره بدون توجه به تنظیم مرورگر
  window.matchMedia = ((orig) => (q) => {
    const m = orig(q)
    if (q === '(prefers-color-scheme: dark)') { Object.defineProperty(m, 'matches', { value: true }); }
    return m
  })(window.matchMedia)
})

// تزریق state قبل از بارگذاری اپ: در IndexedDB «cheshmak» / store «kv» / کلید «state»
async function seed() {
  await page.evaluateOnNewDocument(async (json) => {
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open('cheshmak', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('kv')
      req.onsuccess = () => res(req.result)
      req.onerror = () => rej(req.error)
    })
    await new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite')
      tx.objectStore('kv').put(json, 'state')
      tx.oncomplete = res
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  }, JSON.stringify(state))
}

async function shot(name, hash, setup) {
  await seed()
  await page.goto(`${URL_BASE}#/${hash}`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.nav', { timeout: 10000 })
  await new Promise((r) => setTimeout(r, 600))
  if (setup) await setup()
  await page.screenshot({ path: join(OUT, `${name}.png`) })
  console.log('✓', name)
}

// ─── اسکرین‌شات‌ها ───────────────────────────────────────────────────────────
// ۱) امروز — نمای اصلی
await shot('today', 'today')

// ۲) تقویم شمسی
await shot('calendar', 'calendar')

// ۳) عادت‌ها
await shot('habits', 'habits')

// 4) مناسبت‌ها
await shot('occasions', 'occasions')

// ۵) لیست‌ها
await shot('lists', 'lists')

// ۶) تنظیمات — همگام‌سازی گیت‌هاب
await shot('settings', 'settings')

await browser.close()
console.log('\nاسکرین‌شات‌ها در docs/screenshots/ ذخیره شدند')
