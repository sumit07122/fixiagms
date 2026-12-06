import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    {
      name: 'disable-vite-hmr-websocket',
      apply: 'serve',
      transform(code, id) {
        if (id.includes('vite/dist/client/client.mjs')) {
          return code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });',
          );
        }
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifestFilename: 'manifest.json',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
      devOptions: {
        enabled: process.env.NODE_ENV === 'development',
        type: 'module',
      },
      manifest: {
        id: '/',
        name: 'Fixia GymOS — Gym Management System',
        short_name: 'Fixia GymOS',
        description:
          'Modern gym management operating system for owners, trainers, and members with Digital Pass check-ins, class bookings, Direct UPI payments, and AI coaching.',
        theme_color: '#080B0A',
        background_color: '#080B0A',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        orientation: 'portrait-primary',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        globIgnores: ['**/assets/aistudio/**', '**/*.map'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/__/],
        runtimeCaching: [
          {
            // Never cache API money, payment, attendance, billing, or mutation responses
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
          },
          {
            // Never cache live Firebase Auth / Firestore RPC calls in SW Cache Storage
            urlPattern: /^https:\/\/(?:firestore|identitytoolkit|securetoken)\.googleapis\.com\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 16,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  build: {
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'firebase-vendor',
              test: /node_modules[\\/](?:@?firebase|@grpc|protobufjs)/,
            },
            {
              name: 'react-vendor',
              test: /node_modules[\\/](?:react|react-dom|react-router|lucide-react)/,
            },
            {
              name: 'motion-vendor',
              test: /node_modules[\\/](?:motion|framer-motion)/,
            },
            {
              name: 'portal-super-admin',
              test: /src[\\/]pages[\\/]super-admin[\\/]/,
            },
            {
              name: 'portal-owner',
              test: /src[\\/]pages[\\/]owner[\\/]/,
            },
            {
              name: 'portal-trainer',
              test: /src[\\/]pages[\\/]trainer[\\/]/,
            },
            {
              name: 'portal-member',
              test: /src[\\/]pages[\\/]member[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    // HMR is disabled in AI Studio.
    hmr: false,
    ws: false,
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
