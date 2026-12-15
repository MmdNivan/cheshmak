import { Download, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SchemaVersionError } from '../core/errors'
import { UpdatePrompt } from '../shared/ui/UpdatePrompt'
import { appRuntime } from './bootstrap'
import { readHashTab, TABS, writeHashTab, type Tab } from './navigation/routes'
import { useAppState } from './state/hooks'

function SchemaVersionBlock({ error }: { error: SchemaVersionError }) {
  const [updateReady, setUpdateReady] = useState(false)
  const [backupNote, setBackupNote] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    return appRuntime.platform.updates.subscribeUpdateReady(() => setUpdateReady(true))
  }, [])

  const exportRaw = async () => {
    setExporting(true)
    setBackupNote(null)
    try {
      const raw = await appRuntime.repository.readRaw?.()
      if (!raw) {
        setBackupNote('متن خام داده روی دستگاه پیدا نشد.')
      } else {
        await appRuntime.backupService.exportRawBackup(raw, `v${error.foundVersion}`)
        setBackupNote('کپی خام داده‌ها بدون تغییر ذخیره شد.')
      }
    } catch {
      setBackupNote('پشتیبان‌گیری خام انجام نشد.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="app" dir="rtl">
      <main className="page" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }}>
        <div className="card" style={{ maxWidth: 420, textAlign: 'center', padding: 24 }}>
          <h2 style={{ marginTop: 0 }}>نیاز به به‌روزرسانی برنامه</h2>
          <p style={{ color: 'var(--text-2)', fontSize: 14, lineHeight: 1.8 }}>
            نسخه‌ی داده‌های ذخیره‌شده روی این دستگاه (نسخه‌ی {error.foundVersion}) جدیدتر از این نسخه‌ی برنامه (نسخه‌ی {error.supportedVersion}) است.
            برای محافظت از داده‌ها هیچ تغییری روی آن‌ها نوشته نشده و به‌صورت خودکار بازنویسی نمی‌شوند.
          </p>
          <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap', marginTop: 16 }}>
            {updateReady ? (
              <button type="button" className="btn primary" onClick={() => void appRuntime.platform.updates.applyUpdate()}>
                <RefreshCw size={16} /> به‌روزرسانی و بارگذاری مجدد
              </button>
            ) : (
              <button type="button" className="btn primary" onClick={() => window.location.reload()}>
                <RefreshCw size={16} /> بررسی مجدد
              </button>
            )}
            <button type="button" className="btn" disabled={exporting} onClick={() => void exportRaw()}>
              <Download size={16} /> پشتیبان‌گیری داده‌ی خام
            </button>
          </div>
          {backupNote && (
            <p style={{ color: 'var(--text-2)', fontSize: 13, marginTop: 12, marginBottom: 0 }}>{backupNote}</p>
          )}
          <p style={{ color: 'var(--text-3)', fontSize: 12, marginTop: 14, marginBottom: 0 }}>
            اگر نسخه‌ی جدیدتر در دسترس نیست، می‌توانی با خیال راحت از برنامه خارج شوی؛ داده‌هایت دست‌نخورده می‌مانند.
          </p>
        </div>
      </main>
    </div>
  )
}

export function App() {
  const [ready, setReady] = useState(() => appRuntime.store.isLoaded())
  const [tab, setTab] = useState<Tab>(readHashTab)
  const { settings } = useAppState()
  const loadError = ready ? appRuntime.store.getLoadError() : undefined
  const isSchemaBlocked = loadError instanceof SchemaVersionError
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
  // فقط یک‌بار ثبت می‌شود تا همیشه زیر Sheetها و دیالوگ‌های باز در پشته‌ی LIFO باشد؛ در خطای نسخه خروج پیش‌فرض سیستم آزاد است
  useEffect(() => {
    if (isSchemaBlocked) return
    const goToday = () => {
      writeHashTab('today')
      setTab('today')
    }
    return appRuntime.platform.lifecycle.onBack(() => {
      if (readHashTab() !== 'today') {
        goToday()
        return true
      }
      return false
    })
  }, [isSchemaBlocked])

  // یادآورها: بعد از بارگذاری داده‌ها شروع می‌شود ( در قفل نسخه اجرا نمی‌شود )
  useEffect(() => {
    if (!ready || isSchemaBlocked) return
    const stopReminders = appRuntime.reminderService.start()
    const stopToday = appRuntime.todayStore.start()
    return () => {
      stopReminders()
      stopToday()
    }
  }, [ready, isSchemaBlocked])

  // همگام‌سازی خودکار با گیت‌هاب ( شروع، تغییر، آنلاین، پیش‌زمینه؛ در قفل نسخه متوقف است )
  useEffect(() => {
    if (!ready || isSchemaBlocked) return
    return appRuntime.syncService.startAutoSync()
  }, [ready, isSchemaBlocked])

  // تخلیه‌ی ذخیره‌سازی محلی هنگام رفتن به پس‌زمینه ( best-effort؛ بدون sync شبکه‌ای در پس‌زمینه )
  useEffect(() => {
    if (isSchemaBlocked) return
    return appRuntime.platform.lifecycle.onBackground(() => {
      void appRuntime.persistence.flushSave().catch(() => {})
    })
  }, [isSchemaBlocked])

  if (!ready) return null

  if (loadError instanceof SchemaVersionError) {
    return <SchemaVersionBlock error={loadError} />
  }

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
