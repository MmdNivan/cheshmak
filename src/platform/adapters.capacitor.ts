// ─── آداپتور Capacitor ( اندروید ) ─────────────────────────────────────────────
// در بیلد `--mode capacitor` با alias `#platform-adapter` جای آداپتور وب را می‌گیرد.
// منطق برنامه از این انتخاب بی‌خبر است و فقط با PlatformBundle کار می‌کند.
//
// وضعیت فعلی ( فاز ۱ ): چرخه‌ی حیات ( Back، پیش‌زمینه/پس‌زمینه، شبکه ) بومی است؛ بقیه‌ی پورت‌ها
// همان پیاده‌سازی وب هستند و در WebView اندروید اجرا می‌شوند. storage بومی ( Preferences +
// Keystore )، اعلان بومی و به‌روزرسانی APK در فاز ۲ جایگزین می‌شوند.

import { createCapacitorLifecycle } from './capacitor/lifecycle.capacitor'
import { App, Network } from './capacitor/plugins'
import type { PlatformBundle } from './types'
import { createWebBackup } from './web/backup.web'
import { createWebLogger } from './web/logger.web'
import { createWebNotifications } from './web/notifications.web'
import { createWebConfigStore, createWebKeyValueStore, createWebSecretStore } from './web/storage.web'

export function createPlatform(): PlatformBundle {
  const logger = createWebLogger()
  return {
    storage: createWebKeyValueStore('cheshmak', 'kv'),
    config: createWebConfigStore(logger),
    secrets: createWebSecretStore(logger),
    notifications: createWebNotifications(),
    lifecycle: createCapacitorLifecycle({
      app: App,
      network: Network,
      onError: (e) => logger.warn('خطا در پل چرخه‌ی حیات بومی', e),
    }),
    backup: createWebBackup(),
    // در WebView اندروید Service Worker برای به‌روزرسانی به کار نمی‌آید؛ در فاز ۲ با APK جایگزین می‌شود
    updates: {
      subscribeUpdateReady: () => () => {},
      applyUpdate: async () => {},
    },
    logger,
  }
}
