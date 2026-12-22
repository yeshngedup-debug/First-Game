import { defineConfig } from 'vite';

// Relative base: the built folder works from any sub-path (itch.io, GitHub Pages, a phone file host).
export default defineConfig({
  base: './',
  server: { host: true, port: 5188 },
  preview: { host: true, port: 5189 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
