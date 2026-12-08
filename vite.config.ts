import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development the API runs on :4000; proxying keeps the refresh cookie same-origin. The end-to-end tests point
// the preview server at their own API with API_PROXY_TARGET.
const api = process.env.API_PROXY_TARGET ?? 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: api, changeOrigin: true },
      '/realtime': { target: api, ws: true, changeOrigin: true },
    },
  },
});
