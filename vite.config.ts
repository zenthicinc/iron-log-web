import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/iron-log-web/',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'splash/*.png', 'body/**/*'],
      manifest: {
        name: 'Iron Log',
        short_name: 'Iron Log',
        description: 'Offline gym tracker with muscle maps, plans, live workouts and progress.',
        start_url: '/iron-log-web/',
        scope: '/iron-log-web/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f0f12',
        theme_color: '#0f0f12',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,svg,json}'],
        globIgnores: ['splash/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/splash/'),
            handler: 'CacheFirst',
            options: { cacheName: 'splash', expiration: { maxEntries: 20 } },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2020', assetsInlineLimit: 0 },
})
