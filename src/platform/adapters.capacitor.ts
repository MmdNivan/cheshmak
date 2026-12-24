// ─── آداپتور Capacitor ( اندروید ) ─────────────────────────────────────────────
// در بیلد `--mode capacitor` با alias `#platform-adapter` جای آداپتور وب را می‌گیرد.
// منطق برنامه از این انتخاب بی‌خبر است و فقط با PlatformBundle کار می‌کند.
//
// وضعیت فعلی ( فاز ۱، کامیت انتخاب آداپتور ): همه‌ی پورت‌ها همان پیاده‌سازی وب هستند و در
// WebView اندروید اجرا می‌شوند. چرخه‌ی حیات بومی در کامیت بعدی و storage بومی ( Preferences +
// Keystore )، اعلان بومی و به‌روزرسانی APK در فاز ۲ جایگزین می‌شوند.

import { createWebBackup } from './web/backup.web'
import { createWebLifecycle } from './web/lifecycle.web'
import { createWebLogger } from './web/logger.web'
import { createWebNotifications } from './web/notifications.web'
import { createWebConfigStore, createWebKeyValueStore, createWebSecretStore } from './web/storage.web'
import type { PlatformBundle } from './types'

export function createPlatform(): PlatformBundle {
  const logger = createWebLogger()
  return {
    storage: createWebKeyValueStore('cheshmak', 'kv'),
    config: createWebConfigStore(logger),
    secrets: createWebSecretStore(logger),
    notifications: createWebNotifications(),
    lifecycle: createWebLifecycle(),
    backup: createWebBackup(),
    // در WebView اندروید Service Worker برای به‌روزرسانی به کار نمی‌آید؛ در فاز ۲ با APK جایگزین می‌شود
    updates: {
      subscribeUpdateReady: () => () => {},
      applyUpdate: async () => {},
    },
    logger,
  }
}
