// ─── هوک وضعیت آنلاین/آفلاین از طریق LifecyclePort ────────────────────────────

import { useEffect, useState } from 'react'
import { appRuntime } from '../../app/bootstrap'

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => appRuntime.platform.lifecycle.isOnline())

  useEffect(() => {
    setOnline(appRuntime.platform.lifecycle.isOnline())
    const offOn = appRuntime.platform.lifecycle.onOnline(() => setOnline(true))
    const offOff = appRuntime.platform.lifecycle.onOffline(() => setOnline(false))
    return () => {
      offOn()
      offOff()
    }
  }, [])

  return online
}
