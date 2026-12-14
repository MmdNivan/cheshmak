// ─── هوک مدیریت دکمه‌ی بازگشت ( برای بستن Sheetها در اندروید ) ────────────────

import { useEffect, useRef } from 'react'
import { appRuntime } from '../../app/bootstrap'

export function useBackHandler(active: boolean, onBack: () => void): void {
  const cbRef = useRef(onBack)
  cbRef.current = onBack

  useEffect(() => {
    if (!active) return
    return appRuntime.platform.lifecycle.onBack(() => {
      cbRef.current()
      return true
    })
  }, [active])
}
