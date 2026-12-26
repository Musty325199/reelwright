import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

const core = (p: string) => fileURLToPath(new URL(`../core/${p}`, import.meta.url))

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  define: { __BUILD__: JSON.stringify(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })) },
  resolve: { alias: { '@core': core('src/index.ts'), '@fixtures': core('fixtures/phase3.ts') } },
  server: { fs: { allow: ['..'] } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Reelwright', short_name: 'Reelwright',
        description: 'Topic in. Video package out.',
        display: 'standalone', start_url: '.', scope: '.',
        background_color: '#F3EFE6', theme_color: '#F3EFE6',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // App shell + fonts only. Never cache video/media (metadata-only offline).
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,svg,png}'], globIgnores: ['splash/**'], navigateFallback: 'index.html', navigateFallbackDenylist: [/\/film\/maker/] },
    }),
  ],
})
