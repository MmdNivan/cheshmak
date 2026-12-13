import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Cake, ListTodo, Settings as SettingsIcon, Target, Sun } from 'lucide-react'
import { getState, initStore, isLoaded, hasPendingSave, subscribeState, useAppState } from './lib/appStore'
import { getConfig, syncNow } from './lib/sync'
import { startReminders } from './lib/reminders'
import { TodayPage } from './pages/Today'
import { CalendarPage } from './pages/Calendar'
import { ListsPage } from './pages/Lists'
import { HabitsPage } from './pages/Habits'
import { OccasionsPage } from './pages/Occasions'
import { SettingsPage } from './pages/Settings'
import { UpdatePrompt } from './components/UpdatePrompt'

type Tab = 'today' | 'calendar' | 'lists' | 'habits' | 'occasions' | 'settings'

const TABS: { id: Tab; label: string; Icon: typeof Sun }[] = [
  { id: 'today', label: 'امروز', Icon: Sun },
  { id: 'calendar', label: 'تقویم', Icon: CalendarDays },
  { id: 'lists', label: 'لیست‌ها', Icon: ListTodo },
  { id: 'habits', label: 'عادت‌ها', Icon: Target },
  { id: 'occasions', label: 'مناسبت‌ها', Icon: Cake },
  { id: 'settings', label: 'تنظیمات', Icon: SettingsIcon },
]

function readHash(): Tab {
  const h = window.location.hash.replace('#/', '')
  return (TABS.find((t) => t.id === h)?.id ?? 'today') as Tab
}

export function App() {
  const [ready, setReady] = useState(isLoaded())
  const [tab, setTab] = useState<Tab>(readHash)
  const { settings } = useAppState()
  const theme = settings.theme

  useEffect(() => {
    if (ready) return
    void initStore().then(() => setReady(true))
  }, [ready])

  // تم روشن/تیره؛ «سیستم» از تنظیم مرورگر پیروی می‌کند
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])

  useEffect(() => {
    const onHash = () => setTab(readHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // یادآورهای داخل اپ؛ بعد از بارگذاری داده‌ها شروع می‌شود
  useEffect(() => {
    if (!ready) return
    return startReminders(getState)
  }, [ready])

  // همگام‌سازی با گیت‌هاب: هنگام شروع، بعد از هر تغییر ( حداکثر هر یک دقیقه ) و وقتی دوباره آنلاین می‌شویم
  const syncingRef = useRef(false)
  useEffect(() => {
    if (!ready || !getConfig()) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = 0
    const run = (reason: string) => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        // در حین تایپ یا همگام‌سازی دیگر، به بعد موکول می‌شود
        if (hasPendingSave() || syncingRef.current) {
          run(reason)
          return
        }
        syncingRef.current = true
        last = Date.now()
        try {
          const r = await syncNow()
          if (!r.ok && reason !== 'startup') console.warn('همگام‌سازی:', r.message)
        } finally {
          syncingRef.current = false
        }
      }, Math.max(0, 60_000 - (Date.now() - last)))
    }
    void syncNow().then(() => { last = Date.now() })
    // همگام‌سازی خودکار فقط برای تغییرهای کاربر است، نه نتیجه‌ی خودِ sync
    const unsub = subscribeState(() => {
      if (!syncingRef.current) run('change')
    })
    const onOnline = () => run('online')
    window.addEventListener('online', onOnline)
    return () => {
      clearTimeout(timer)
      unsub()
      window.removeEventListener('online', onOnline)
    }
  }, [ready])

  if (!ready) return null

  const go = (id: Tab) => {
    window.location.hash = `/${id}`
    setTab(id)
  }

  return (
    <div className="app" dir="rtl">
      <main className="page">
        {tab === 'today' && <TodayPage />}
        {tab === 'calendar' && <CalendarPage />}
        {tab === 'lists' && <ListsPage />}
        {tab === 'habits' && <HabitsPage />}
        {tab === 'occasions' && <OccasionsPage />}
        {tab === 'settings' && <SettingsPage />}
      </main>
      <nav className="nav">
        <div className="nav-inner">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} className={`nav-item${tab === id ? ' active' : ''}`} onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined}>
              <Icon size={21} strokeWidth={tab === id ? 2.4 : 1.8} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
      <UpdatePrompt />
    </div>
  )
}
