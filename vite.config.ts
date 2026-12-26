import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
      },
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'مهام — منظّم المهام',
        short_name: 'مهام',
        description: 'قوائم مهام، تقويم، لوحة، تركيز، وعادات — مع مزامنة ونسخ احتياطي على Google Drive.',
        lang: 'ar',
        dir: 'rtl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
        background_color: '#f4f3ee',
        theme_color: '#2d50e6',
        categories: ['productivity', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'اليوم', url: '/?view=today', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'التركيز', url: '/?view=focus', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
    }),
  ],
  server: { host: '0.0.0.0', port: 12001, strictPort: true, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 12000, strictPort: true, allowedHosts: true },
});
