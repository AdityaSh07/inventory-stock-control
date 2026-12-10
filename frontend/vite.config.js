import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The React app calls the API at /api/... (see src/api/client.js). During development Vite's
// server forwards those requests to the FastAPI server with /api removed, so the browser only
// ever talks to one address: the auth cookies just work, with no CORS or cross-site cookie setup.
// API_TARGET chooses which backend to forward to (default: uvicorn on port 8000).
const apiTarget = process.env.API_TARGET ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        // The backend scopes the refresh cookie to /auth; seen through the proxy that is /api/auth.
        cookiePathRewrite: { '/auth': '/api/auth' },
      },
    },
  },
})
