import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      // نسخه‌ی جدید بی‌صدا جایگزین نمی‌شود؛ UpdatePrompt منتظر waiting می‌ماند و خودش رفرش می‌کند
      registerType: 'prompt',
      injectRegister: 'script',
      // برنامه روی GitHub Pages با مسیر زیرپوشه هم کار می‌کند
      manifest: {
        name: 'یادسار',
        short_name: 'یادسار',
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
  ],
})
