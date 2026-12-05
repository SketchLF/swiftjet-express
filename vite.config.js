import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React app runs on Vite (5173) and forwards API calls to the Express server (3000).
const proxy = { '/api': 'http://localhost:3000' };

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Libraries change far less often than our own code. Keeping them in separate files means a
        // redeploy only changes the app file, and browsers keep the cached library files.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
});
