import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { appRuntime } from '../../app/bootstrap'
import { useOnline } from '../hooks/useOnline'

/**
 * پیام « نسخه‌ی جدید آماده است ».
 * منطق تشخیص و اعمال به‌روزرسانی به پلتفرم ( UpdatePort ) واگذار شده است.
 */
export function UpdatePrompt() {
  const [ready, setReady] = useState(false)
  const online = useOnline()

  useEffect(() => {
    return appRuntime.platform.updates.subscribeUpdateReady(() => setReady(true))
  }, [])

  const update = () => {
    void appRuntime.platform.updates.applyUpdate()
  }

  return (
    <>
      {ready && (
        <div className="update-toast" role="status">
          <span>نسخه‌ی جدید آماده است</span>
          <button type="button" className="btn primary" onClick={update}>
            <RefreshCw size={15} /> به‌روزرسانی
          </button>
        </div>
      )}
      {!online && <div className="offline-pill">آفلاین</div>}
    </>
  )
}
