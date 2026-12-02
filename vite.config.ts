import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Nuestra historia',
        short_name: 'Nuestra historia',
        description: 'Un álbum de cumpleaños con fotos, recuerdos y una carta.',
        lang: 'es-MX',
        display: 'standalone',
        background_color: '#fbf5ee',
        theme_color: '#fbf5ee',
        // Keep the invitation URL when Safari adds the current page to Home Screen.
        start_url: undefined,
        id: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,png,jpg,woff2}'],
        navigateFallbackDenylist: [/\.[^/]+$/],
      },
    }),
  ],
})
