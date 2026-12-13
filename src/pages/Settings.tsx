import { Bell, Download, RotateCcw, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { GithubSection } from '../components/GithubSection'
import { dispatch, exportJson, useAppState } from '../lib/appStore'
import { saveState } from '../lib/db'
import {
  canNotify, notificationPermission, requestNotifications,
} from '../lib/reminders'

const THEMES = [
  { v: 'system', label: 'پیش‌فرض سیستم' },
  { v: 'light', label: 'روشن' },
  { v: 'dark', label: 'تیره' },
] as const

const PERM_LABEL: Record<string, string> = {
  granted: 'فعال',
  denied: 'مسدود شده ( از تنظیمات مرورگر باز کن )',
  default: 'خیر',
  unsupported: 'مرورگر پشتیبانی نمی‌کند',
}

export function SettingsPage() {
  const { settings } = useAppState()
  const fileRef = useRef<HTMLInputElement>(null)
  const [perm, setPerm] = useState(notificationPermission)

  const enableNotifications = async () => setPerm(await requestNotifications())

  const download = () => {
    const blob = new Blob([exportJson()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `yadsar-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const restore = async (file: File) => {
    try {
      const state = JSON.parse(await file.text())
      if (!Array.isArray(state.tasks)) throw new Error('bad file')
      await saveState(JSON.stringify(state))
      dispatch({ type: 'load', state })
    } catch {
      alert('فایل پشتیبان معتبر نیست')
    }
  }

  return (
    <>
      <h1 className="page-title">تنظیمات</h1>

      <div className="section-title">ظاهر</div>
      <div className="card">
        <div className="row-item">
          <span>تم</span>
          <select className="field" aria-label="تم" style={{ width: 'auto' }} value={settings.theme}
            onChange={(e) => dispatch({ type: 'setSettings', patch: { theme: e.target.value as typeof settings.theme } })}>
            {THEMES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <div className="section-title">یادآور</div>
      <div className="card">
        <div className="row-item">
          <span>اعلان مرورگر<br />
            <small style={{ color: 'var(--text-2)' }}>
              تسک‌هایی که ساعت دارند و عادت‌ها؛ وقتی برنامه باز است.
            </small>
          </span>
          {perm === 'granted' || !canNotify() ? (
            <span className="chip on">{PERM_LABEL[perm]}</span>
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
          <button type="button" className="btn" onClick={download}><Download size={16} /> دانلود</button>
        </div>
        <div className="row-item">
          <span>بازیابی<br /><small style={{ color: 'var(--text-2)' }}>جایگزین شدن کل داده‌ها</small></span>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Upload size={16} /> انتخاب فایل</button>
          <input ref={fileRef} type="file" accept="application/json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = '' }} />
        </div>
        <div className="row-item">
          <span>پاک کردن همه‌چیز</span>
          <button type="button" className="btn danger"
            onClick={() => { if (confirm('همه‌ی داده‌ها پاک می‌شوند. مطمئنی؟')) dispatch({ type: 'reset' }) }}>
            <RotateCcw size={16} /> پاک کردن
          </button>
        </div>
      </div>

      <p style={{ color: 'var(--text-3)', fontSize: 12, textAlign: 'center', marginTop: 24 }}>یادسار · نسخه ۰.۷</p>
    </>
  )
}
