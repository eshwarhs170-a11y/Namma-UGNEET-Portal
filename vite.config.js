import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'robots.txt'],
      manifest: {
        name: 'NammaUGNEET — KEA Counselling Portal',
        short_name: 'NammaUGNEET',
        description: 'Predict, plan, and prioritize your Karnataka NEET UG counselling options.',
        theme_color: '#1b2a4a',
        background_color: '#fbfaf6',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          }
        ]
      }
    })
  ],
  server: {
    port: 8080,
    // ── Dev Proxy ────────────────────────────────────────────────────────────
    // Forwards /api/* calls to the live Vercel deployment so local dev works
    // without needing `vercel dev` or a local MongoDB connection.
    // The proxy is server-side (Node → Vercel), so there are no CORS issues.
    proxy: {
      // Only proxy read APIs. Telemetry POSTs stay local (and simply no-op)
      // so local development never writes to the production database.
      '/api/allotments': {
        target: 'https://namma-ugneet-portal.vercel.app',
        changeOrigin: true,
        secure: true,
      },
      '/api/stats': {
        target: 'https://namma-ugneet-portal.vercel.app',
        changeOrigin: true,
        secure: true,
      },
    },
    headers: {
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://www.google-analytics.com https://analytics.google.com https://region1.google-analytics.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self';"
    }
  }
})