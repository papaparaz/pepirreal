import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { devApi } from './scripts/vite-api.ts'

/**
 * /privacy is a static page (public/privacy/index.html). Vercel serves it at /privacy; the dev and
 * preview servers would hand out the app instead, so point them at the file.
 */
function privacyPage(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    if (req.url && /^\/privacy\/?(\?|$)/.test(req.url)) req.url = req.url.replace(/^\/privacy\/?/, '/privacy/index.html')
    next()
  }
  return {
    name: 'privacy-page',
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  }
}

const samples = readdirSync('public/samples', { recursive: true, encoding: 'utf8' })
  .filter(file => file.endsWith('.mp3')).sort().map(file => `samples/${file}`)
const revision = createHash('sha256')
for (const path of samples) revision.update(path).update(readFileSync(`public/${path}`))
const sampleCache = `jazz-sounds-${revision.digest('hex').slice(0, 16)}`

export default defineConfig({
  define: {
    __SAMPLES__: JSON.stringify(samples),
    __SAMPLE_CACHE__: JSON.stringify(sampleCache),
  },
  plugins: [
    react(),
    devApi(),
    privacyPage(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // SoundProgress registers and observes the worker
      includeAssets: ['favicon.svg', 'icon-180.png'],
      manifest: {
        name: 'Pepirreal',
        short_name: 'Pepirreal',
        description: 'Cifrados y play along de estándares de jazz, compatible con enlaces irealb://.',
        theme_color: '#1e1e1e',
        background_color: '#1e1e1e',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        // SoundProgress warms the runtime cache only when playback is not fetching.
        globPatterns: ['**/*.{js,css,html,mjs,svg,png,woff2}', 'data/library.json'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/samples\//, /^\/data\//, /^\/api\//, /^\/privacy/],
        runtimeCaching: [
          {
            // Pepirreal: the forum charts and genre lists, kept for offline use after the first visit
            urlPattern: /\/data\/genres\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'pepirreal-genres' },
          },
          {
            urlPattern: /\/samples\/.*\.mp3$/,
            handler: 'CacheFirst',
            options: { cacheName: sampleCache },
          },
        ],
      },
    }),
  ],
  // relative paths: the same build runs at a site's root, in a sub-folder and inside the phone apps
  base: './',
  build: { target: 'es2022' },
})
