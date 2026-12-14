import { useEffect, useState } from 'react'
import { UpdatePrompt } from '../shared/ui/UpdatePrompt'
import { appRuntime } from './bootstrap'
import { readHashTab, TABS, writeHashTab, type Tab } from './navigation/routes'
import { useAppState } from './state/hooks'

export function App() {
  const [ready, setReady] = useState(() => appRuntime.store.isLoaded())
  const [tab, setTab] = useState<Tab>(readHashTab)
  const { settings } = useAppState()
  const theme = settings.theme

  useEffect(() => {
    if (ready) return
    void appRuntime.persistence.init().then(() => setReady(true))
  }, [ready])

  // تم روشن/تیره؛ «سیستم» از تنظیم سیستم‌عامل پیروی می‌کند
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
    const onHash = () => setTab(readHashTab())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // دکمه‌ی Back در اندروید: اگر در تب دیگری هستیم به « امروز » برمی‌گردد
  useEffect(() => {
    const goToday = () => {
      writeHashTab('today')
      setTab('today')
    }
    return appRuntime.platform.lifecycle.onBack(() => {
      if (tab !== 'today') {
        goToday()
        return true
      }
      return false
    })
  }, [tab])

  // یادآورها: بعد از بارگذاری داده‌ها شروع می‌شود
  useEffect(() => {
    if (!ready) return
    return appRuntime.reminderService.start()
  }, [ready])

  // همگام‌سازی خودکار با گیت‌هاب ( شروع، تغییر، آنلاین، پیش‌زمینه )
  useEffect(() => {
    if (!ready) return
    return appRuntime.syncService.startAutoSync()
  }, [ready])

  if (!ready) return null

  const go = (id: Tab) => {
    writeHashTab(id)
    setTab(id)
  }

  return (
    <div className="app" dir="rtl">
      <main className="page">
        {TABS.map(({ id, Page }) => id === tab && <Page key={id} />)}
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
