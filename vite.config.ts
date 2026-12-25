import { defineConfig } from 'vite';
import { phoneLink } from './server/phone-link.mjs';
import { realmLink } from './server/realm-link.mjs';

// Relative base: the built folder works from any sub-path (itch.io, GitHub Pages, a phone file host).
export default defineConfig({
  base: './',
  server: { host: true, port: 5188 },
  preview: { host: true, port: 5189 },
  // The realm is the one world all players share. It runs inside the dev server and the preview; `npm run realm` runs it on its own.
  plugins: [phoneLink(), realmLink()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'pad.html'] } },
});
