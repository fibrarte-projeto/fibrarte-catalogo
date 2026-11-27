import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  server: {
    host: true,
    port: 3000,
    // Generated files can be locked by PDF viewers on Windows; only source files need HMR.
    watch: { ignored: ['**/output/**'] }
  },
  preview: {
    host: true,
    port: 3000
  }
});
