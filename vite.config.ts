import { defineConfig } from 'vite';
import { phoneLink } from './server/phone-link.mjs';

// Relative base: the built folder works from any sub-path (itch.io, GitHub Pages, a phone file host).
export default defineConfig({
  base: './',
  server: { host: true, port: 5188 },
  preview: { host: true, port: 5189 },
  plugins: [phoneLink()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'pad.html'] } },
});
