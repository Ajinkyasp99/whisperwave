import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * `HTTPS=1` serves over TLS with a self-signed certificate.
 *
 * Browsers only expose getUserMedia in a secure context, and `localhost` is
 * the sole plaintext exception - so testing phone-to-phone over the LAN, which
 * is the whole point of this app, requires it.
 */
const https = process.env.HTTPS === '1';

export default defineConfig({
  base: '/whisperwave/',
  plugins: [
    react(),
    tailwindcss(),
    ...(https ? [basicSsl()] : []),
    /*
     * An app whose selling point is needing no network should not need one to
     * load either. The service worker precaches the whole shell - including
     * the AudioWorklet, which is fetched by URL at runtime - and the manifest
     * is generated here so its paths follow `base` instead of pointing at the
     * site root, where GitHub Pages serves someone else's 404.
     */
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'WhisperWave',
        short_name: 'WhisperWave',
        description: 'Data through the air, no networks required.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#180a31',
        theme_color: '#180a31',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: { target: 'es2022' },
});
