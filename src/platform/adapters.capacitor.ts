// ─── آداپتور Capacitor ( اندروید ) ─────────────────────────────────────────────
// در بیلد `--mode capacitor` با alias `#platform-adapter` جای آداپتور وب را می‌گیرد.
// منطق برنامه از این انتخاب بی‌خبر است و فقط با PlatformBundle کار می‌کند.
//
// وضعیت فعلی ( فاز ۱ ): این پورت‌ها بومی‌اند:
//   - lifecycle: دکمه‌ی Back، پیش‌زمینه/پس‌زمینه، شبکه
//   - backup:    نوشتن در Cache و Share، خواندن فایل با انتخابگر سیستم
// بقیه ( storage، updates ) همان پیاده‌سازی وب هستند و در WebView اندروید اجرا می‌شوند؛
// storage بومی ( Preferences + Keystore ) و به‌روزرسانی APK در فاز ۲ می‌آیند.
// اعلان‌ها در این فاز «پشتیبانی نمی‌شود» گزارش می‌شوند ( notifications.capacitor.ts )؛
// اعلان بومی در فاز ۲ می‌آید.

import { createCapacitorBackup } from './capacitor/backup.capacitor'
import { createCapacitorLifecycle } from './capacitor/lifecycle.capacitor'
import { createUnsupportedNotifications } from './capacitor/notifications.capacitor'
import { App, Directory, Encoding, FilePicker, Filesystem, Network, Share } from './capacitor/plugins'
import type { PlatformBundle } from './types'
import { createWebLogger } from './web/logger.web'
import { createWebConfigStore, createWebKeyValueStore, createWebSecretStore } from './web/storage.web'

export function createPlatform(): PlatformBundle {
  const logger = createWebLogger()
  return {
    storage: createWebKeyValueStore('cheshmak', 'kv'),
    config: createWebConfigStore(logger),
    secrets: createWebSecretStore(logger),
    notifications: createUnsupportedNotifications(),
    lifecycle: createCapacitorLifecycle({
      app: App,
      network: Network,
      onError: (e) => logger.warn('خطا در پل چرخه‌ی حیات بومی', e),
    }),
    backup: createCapacitorBackup({
      filesystem: Filesystem,
      share: Share,
      picker: FilePicker,
      cacheDirectory: Directory.Cache,
      utf8Encoding: Encoding.UTF8,
      logger,
    }),
    // در WebView اندروید Service Worker برای به‌روزرسانی به کار نمی‌آید؛ در فاز ۲ با APK جایگزین می‌شود
    updates: {
      subscribeUpdateReady: () => () => {},
      applyUpdate: async () => {},
    },
    logger,
  }
}
