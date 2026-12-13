import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'

/**
 * پیام « نسخه‌ی جدید آماده است ». service worker نسخه‌ی تازه را install می‌کند و
 * در وضعیت waiting می‌گذارد؛ تا رفرش نشود نسخه‌ی قدیمی اجرا می‌شود.
 * مستقیم به وضعیت SW گوش می‌دهیم ( hook پلاگین در نسخه‌ی ۲ رخداد waiting را از دست می‌دهد ).
 */
export function UpdatePrompt() {
  const [ready, setReady] = useState(false)
  const [off, setOff] = useState(!navigator.onLine)

  useEffect(() => {
    let cancelled = false

    const detect = async () => {
      if (!('serviceWorker' in navigator)) return
      const reg = await navigator.serviceWorker.getRegistration()
      if (cancelled) return
      if (reg?.waiting) {
        setReady(true)
        return
      }
      // نسخه‌ی جدید در حال نصب است؛ وقتی install شد waiting می‌شود
      reg?.addEventListener('updatefound', () => {
        const installing = reg.installing
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller && !cancelled) setReady(true)
        })
      })
      // مرورگر sw.js را خودش هر بار نمی‌گیرد؛ دوره‌ای می‌پرسیم نسخه‌ی تازه‌ای هست یا نه
      const check = () => void reg?.update().catch(() => {})
      const hourly = setInterval(check, 30 * 60 * 1000)
      // و کمی بعد از باز شدن صفحه هم یک بار
      const first = setTimeout(check, 20_000)
      if (reg) check()
      cleanupFns.push(() => {
        clearInterval(hourly)
        clearTimeout(first)
      })
    }

    const cleanupFns: (() => void)[] = []
    void detect()
    return () => {
      cancelled = true
      for (const fn of cleanupFns) fn()
    }
  }, [])

  /** نسخه‌ی waiting را بیدار می‌کند و صفحه را روی نسخه‌ی تازه می‌آورد */
  const update = async () => {
    if (!('serviceWorker' in navigator)) {
      window.location.reload()
      return
    }
    const reg = await navigator.serviceWorker.getRegistration()
    // workbox به پیام SKIP_WAITING گوش می‌دهد و فوراً activate می‌شود
    reg?.waiting?.postMessage({ type: 'SKIP_WAITING' })
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
    // اگر به هر دلیل کنترل عوض نشد، رفرش معمولی خودش نسخه‌ی جدید را می‌آورد
    setTimeout(() => window.location.reload(), 3000)
  }

  useEffect(() => {
    const on = () => setOff(false)
    const offFn = () => setOff(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', offFn)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', offFn)
    }
  }, [])

  return (
    <>
      {ready && (
        <div className="update-toast" role="status">
          <span>نسخه‌ی جدید آماده است</span>
          <button type="button" className="btn primary" onClick={() => void update()}>
            <RefreshCw size={15} /> به‌روزرسانی
          </button>
        </div>
      )}
      {off && <div className="offline-pill">آفلاین</div>}
    </>
  )
}
