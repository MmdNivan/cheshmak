import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isCapacitor = mode === 'capacitor'

  return {
    resolve: {
      alias: {
        // انتخاب آداپتور پلتفرم در زمان build؛ بیلد وب هرگز کد Capacitor را نمی‌بیند
        '#platform-adapter': fileURLToPath(
          new URL(isCapacitor ? './src/platform/adapters.capacitor.ts' : './src/platform/adapters.web.ts', import.meta.url),
        ),
      },
    },
    // مسیر نسبی assetها هم در GitHub Pages ( زیرپوشه ) و هم در Capacitor WebView درست کار می‌کند
    base: './',
    plugins: [
      react(),
      // در بیلد مخصوص Capacitor ( --mode capacitor ) هیچ Service Worker یا Web Manifestی تولید نمی‌شود
      // تا WebView اندروید روی باندل قدیمی قفل نشود؛ خروجی وب/PWA بدون تغییر باقی می‌ماند.
      ...(!isCapacitor
        ? [
            VitePWA({
              // نسخه‌ی جدید بی‌صدا جایگزین نمی‌شود؛ UpdatePrompt منتظر waiting می‌ماند و خودش رفرش می‌کند
              registerType: 'prompt',
              injectRegister: 'script',
              // برنامه روی GitHub Pages با مسیر زیرپوشه هم کار می‌کند
              manifest: {
                name: 'چشمک',
                short_name: 'چشمک',
                description: 'تقویم، تسک و عادت‌های شخصی',
                lang: 'fa',
                dir: 'rtl',
                start_url: './',
                display: 'standalone',
                background_color: '#f7f7f8',
                theme_color: '#4772e3',
                icons: [
                  { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
                  { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                  { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                  { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                ],
              },
              workbox: {
                // همه‌ی فایل‌های ساخت برای استفاده‌ی آفلاین نگه داشته می‌شوند
                globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
              },
            }),
          ]
        : []),
    ],
  }
})
