import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

// Vite config — exposes the dev server on the LAN over HTTPS so phones
// on the same WiFi can:
//   1) reach the dev server at https://<ip>:5173
//   2) actually use the camera (getUserMedia is blocked on insecure
//      HTTP origins by all modern mobile browsers)
//
// The server ALSO proxies /api/* to the backend so the browser never
// makes a cross-origin (mixed-content) request. From the browser's
// perspective every /api call goes to the same origin (this Vite
// server), avoiding the "Mixed Content" block in Chrome/Safari.

const BACKEND_HOST = process.env.VITE_BACKEND_HOST || '127.0.0.1';
const BACKEND_PORT = process.env.VITE_BACKEND_PORT || '8002';
const CURRENCY_PORT = process.env.VITE_CURRENCY_PORT || '8001';

export default defineConfig({
  plugins: [
    basicSsl(),                  // auto-generated self-signed cert
    react(),
    tailwindcss(),
  ],
  server: {
    host: '0.0.0.0',             // listen on all interfaces (LAN-friendly)
    port: 5173,
    strictPort: false,
    proxy: {
      // Main backend → http://<host>:<port>
      '/api': {
        target: `http://${BACKEND_HOST}:${BACKEND_PORT}`,
        changeOrigin: true,
        // rewrite: none needed — the Vite proxy keeps the /api/* path
        // (so /api/auth/login on the browser hits /api/auth/login on backend)
        configure: (proxy) => {
          // log every request so we can see what's flowing
          proxy.on('proxyReq', (proxyReq, req) => {
            console.log(`[proxy] ${req.method} ${req.url} → ${BACKEND_HOST}:${BACKEND_PORT}`);
          });
          proxy.on('error', (err, req) => {
            console.error(`[proxy] ERROR on ${req.url}:`, err.message);
          });
        },
      },
      // Currency service gets its own pass-through for /api/currency
      // (in case you want to bypass the main-backend proxy and hit the
      // service directly later — currently the main backend already
      // proxies /api/currency/* to :8001)
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
})
