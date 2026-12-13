import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const SKY = '#8fd3ff';

export default defineConfig({
  // three.js alone is ~500 kB minified; a single chunk is fine for this game.
  build: { chunkSizeWarningLimit: 1500 },
  test: { environment: 'node' },
  plugins: [
    VitePWA({
      // A new version downloads in the background and takes over on the next launch.
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'Power Robots',
        short_name: 'Power Robots',
        lang: 'pl',
        display: 'fullscreen',
        orientation: 'landscape',
        theme_color: SKY,
        background_color: SKY,
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The whole game works offline, music included. The limit is raised above the 2 MiB default so a growing bundle
        // is not silently left out of the offline cache.
        globPatterns: ['**/*.{js,css,html,png,svg,ico,mp3}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
});
