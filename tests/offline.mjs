// Serves a built folder straight into the page: no port, no server process.
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff' };
export const ORIGIN = 'https://ninefold.test';
export async function launch(dir, context = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ serviceWorkers: 'block', ...context });
  await ctx.route(`${ORIGIN}/**`, async (route) => {
    const asked = new URL(route.request().url()).pathname;
    const path = asked === '/' ? '/index.html' : asked;
    try {
      const body = await readFile(join(dir, path));
      await route.fulfill({ body, contentType: TYPES[extname(path)] ?? 'application/octet-stream' });
    } catch { await route.fulfill({ status: 404, body: '' }); }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 1200)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', (e.stack || e.message).slice(0, 700)); });
  return { browser, ctx, page, errors };
}
