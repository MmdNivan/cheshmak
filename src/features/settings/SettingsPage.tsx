import { Bell, Download, RotateCcw, Share2 as ShareIcon, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { appRuntime } from '../../app/bootstrap'
import { useAppState } from '../../app/state/hooks'
import type { NotificationPermission } from '../../core/ports/notifications'
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog'
import { GithubSection } from './components/GithubSection'

const THEMES = [
  { v: 'system', label: 'پیش‌فرض سیستم' },
  { v: 'light', label: 'روشن' },
  { v: 'dark', label: 'تیره' },
] as const

const PERM_LABEL: Record<NotificationPermission, string> = {
  granted: 'فعال',
  denied: 'مسدود شده ( از تنظیمات برنامه یا مرورگر باز کن )',
  default: 'خیر',
  unsupported: 'در این نسخه پشتیبانی نمی‌شود',
}

/** فقط «فعال» باید ظاهرِ روشن بگیرد؛ «پشتیبانی نمی‌شود» و «مسدود» با چیپ خنثی نمایش داده می‌شوند */
const PERM_CHIP_ON: Record<NotificationPermission, boolean> = {
  granted: true,
  denied: false,
  default: false,
  unsupported: false,
}

export function SettingsPage() {
  const state = useAppState()
  const { settings } = state
  const notifications = appRuntime.platform.notifications
  // در وب فایل دانلود می‌شود؛ در اندروید Share sheet باز می‌شود. دکمه باید همان را بگوید که اتفاق می‌افتد
  const exportShares = appRuntime.platform.backup.exportMode === 'share'
  const [perm, setPerm] = useState<NotificationPermission>(() =>
    notifications.canNotify() ? 'default' : 'unsupported',
  )
  const [confirmReset, setConfirmReset] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void notifications.permission().then((p) => {
      if (active) setPerm(p)
    })
    return () => {
      active = false
    }
  }, [notifications])

  const enableNotifications = async () => setPerm(await notifications.requestPermission())

  // اگر خروجی شکست بخورد ( مثلاً سیستم اجازه‌ی باز کردن Share sheet را ندهد ) کاربر باید بفهمد؛
  // در غیر این صورت دکمه هیچ واکنشی نشان نمی‌دهد و فکر می‌کند بکاپ گرفته شده
  const download = async () => {
    setExportError(null)
    try {
      await appRuntime.backupService.exportBackup(state)
    } catch {
      setExportError('پشتیبان‌گیری انجام نشد؛ دوباره تلاش کن')
    }
  }

  const restore = async () => {
    setRestoreError(null)
    const res = await appRuntime.backupService.restoreBackup()
    if (!res.ok && res.message) setRestoreError(res.message)
  }

  return (
    <>
      <h1 className="page-title">تنظیمات</h1>

      <div className="section-title">ظاهر</div>
      <div className="card">
        <div className="row-item">
          <span>تم</span>
          <select className="field" aria-label="تم" style={{ width: 'auto' }} value={settings.theme}
            onChange={(e) => appRuntime.dispatch({ type: 'setSettings', patch: { theme: e.target.value as typeof settings.theme } })}>
            {THEMES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <div className="section-title">یادآور</div>
      <div className="card">
        <div className="row-item">
          <span>اعلان یادآور<br />
            <small style={{ color: 'var(--text-2)' }}>
              تسک‌هایی که ساعت دارند و عادت‌ها.
            </small>
          </span>
          {perm === 'granted' || !notifications.canNotify() ? (
            <span className={`chip${PERM_CHIP_ON[perm] ? ' on' : ''}`}>{PERM_LABEL[perm]}</span>
          ) : (
            <button type="button" className="btn" onClick={() => void enableNotifications()}>
              <Bell size={16} /> فعال کردن
            </button>
          )}
        </div>
      </div>

      <GithubSection />

      <div className="section-title">داده‌ها</div>
      <div className="card">
        <div className="row-item">
          <span>پشتیبان‌گیری<br /><small style={{ color: 'var(--text-2)' }}>یک فایل JSON از همه‌ی داده‌ها</small></span>
          <button type="button" className="btn" onClick={() => void download()}>
            {exportShares ? <ShareIcon size={16} /> : <Download size={16} />} {exportShares ? 'اشتراک‌گذاری' : 'دانلود'}
          </button>
        </div>
        {exportError && (
          <div className="row-item">
            <span style={{ color: 'var(--danger)', fontSize: 13 }}>{exportError}</span>
          </div>
        )}
        <div className="row-item">
          <span>بازیابی<br /><small style={{ color: 'var(--text-2)' }}>جایگزین شدن کل داده‌ها</small></span>
          <button type="button" className="btn" onClick={() => void restore()}><Upload size={16} /> انتخاب فایل</button>
        </div>
        {restoreError && (
          <div className="row-item">
            <span style={{ color: 'var(--danger)', fontSize: 13 }}>{restoreError}</span>
          </div>
        )}
        <div className="row-item">
          <span>پاک کردن همه‌چیز</span>
          <button type="button" className="btn danger" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={16} /> پاک کردن
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="پاک کردن همه‌چیز"
        message="همه‌ی تسک‌ها، عادت‌ها و رویدادهای محلی پاک می‌شوند. مطمئنی؟"
        confirmLabel="پاک کردن"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false)
          appRuntime.dispatch({ type: 'reset' })
        }}
      />

      <p style={{ color: 'var(--text-3)', fontSize: 12, textAlign: 'center', marginTop: 24 }}>چشمک · نسخه ۰.۷</p>
    </>
  )
}
