/// <reference types="@capacitor/cli" />
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  // شناسه‌ی بسته‌ی اندروید؛ بعد از اولین انتشار روی دستگاه تغییرش یعنی اپ جداگانه
  appId: 'ir.mmdnivan.cheshmak',
  appName: 'چشمک',
  // خروجی `npm run build:capacitor` ( بدون Service Worker و Manifest )
  webDir: 'dist',
}

export default config
