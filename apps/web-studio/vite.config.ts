import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/ai', 'firebase/firestore', 'firebase/auth', 'firebase/remote-config', 'firebase/app-check'],
          vendor: ['react', 'react-dom', 'lucide-react']
        }
      }
    }
  }
});
