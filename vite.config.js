import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serveert de site onder /ooste-website/
export default defineConfig({
  base: '/ooste-website/',
  plugins: [react()],
});
