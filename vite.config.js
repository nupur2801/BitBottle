import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '18.224.37.255',
    port: 5173,
    proxy: {
      '/api': 'http://18.224.37.255:5000'
    }
  }
});
