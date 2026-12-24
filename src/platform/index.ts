// ─── نقطه‌ی انتخاب پلتفرم ────────────────────────────────────────────────────────
// خودِ این فایل هیچ آداپتوری را import نمی‌کند؛ Vite با alias `#platform-adapter` بسته به mode
// یکی از دو فایل را انتخاب می‌کند:
//   - بیلد وب/PWA و تست‌ها  → adapters.web.ts  ( بدون هیچ کد Capacitor )
//   - `--mode capacitor`    → adapters.capacitor.ts
// تنها این خط import است که بین دو بیلد فرق می‌کند؛ بقیه‌ی برنامه فقط PlatformBundle می‌بیند.

import { createPlatform } from '#platform-adapter'

export { createPlatform }
export type { PlatformBundle } from './types'
