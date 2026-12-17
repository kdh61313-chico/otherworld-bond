import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 에서는 /otherworld-bond/ 경로 아래에서 열려요.
const base = process.env.GITHUB_PAGES ? '/otherworld-bond/' : './'

export default defineConfig({
  base,
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: '이계연',
        short_name: '이계연',
        description: '이계연(異界緣) — 두 세계를 잇는 인연의 이야기',
        theme_color: '#0f1424',
        background_color: '#0f1424',
        display: 'fullscreen',
        orientation: 'landscape',
        start_url: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // 3D 에셋과 글씨체는 처음 받을 때 저장해 두고, 다음부터는 바로 꺼내 써요
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\.(glb|woff2?)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'game-assets', expiration: { maxEntries: 400 } }
          }
        ]
      }
    })
  ]
})
