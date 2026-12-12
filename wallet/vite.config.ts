import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import mkcert from 'vite-plugin-mkcert'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // `vite build --mode native` (npm run build:native) produces the bundle that
  // gets wrapped into the Android APK. Its assets ship inside the app, so the
  // service worker has nothing to add — and leaving it registered would make a
  // freshly installed APK serve the previous version out of cache until the
  // user accepted an update prompt.
  const isNativeBuild = mode === 'native'

  return {
  plugins: [
    react(),
    tailwindcss(),
    ...(command === 'serve' && !process.env.SKIP_MKCERT ? [mkcert()] : []),
    VitePWA({
      registerType: 'prompt',
      injectRegister: isNativeBuild ? null : 'auto',
      includeAssets: ['favicon.svg'],
      devOptions: {
        enabled: true,
        type: 'module',
      },
      manifest: {
        name: 'MyWallet',
        short_name: 'MyWallet',
        description: 'A personal, fully offline expense tracker.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0f19',
        theme_color: '#0b0f19',
        categories: ['finance'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/icons/icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
      },
    }),
  ],
  server: {
    host: true,
  },
  preview: {
    host: true,
  },
  }
})
