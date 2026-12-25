// Serves the built game together with its realm, without any building tools: `npm run build`, then `npm run realm`.
// PORT (5190), HOST (every address), REALM_DB (data/realm.db), REALM_ORIGINS (other pages that may join, with commas), REALM_PROXY=1 behind a proxy.
import { createReadStream, createWriteStream } from 'node:fs';
import { readdir, rename, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';
import { linkPhones } from './phone-link.mjs';
import { mindTheEnd, openRealm } from './realm-link.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};
const root = fileURLToPath(new URL('../dist', import.meta.url));

/** Files that have been packed, and how long they are then. Models lose half their weight on the way to the players. */
const packed = new Map();
/** Packs everything that shrinks, one file after the other, and keeps it beside the file for the next start. Until then files go out as they are. */
async function pack(dir) {
  for (const f of await readdir(dir)) {
    if (!/\.(glb|bin|js|css)$/.test(f)) continue;
    const file = join(dir, f), to = `${file}.gz`;
    const [s, had] = [await stat(file), await stat(to).catch(() => null)];
    if (!had || had.mtimeMs < s.mtimeMs) {
      await pipeline(createReadStream(file), createGzip({ level: 6 }), createWriteStream(`${to}.part`));
      await rename(`${to}.part`, to);
    }
    packed.set(file, (await stat(to)).size);
  }
}

async function answer(req, res) {
  const no = (code, x) => {
    res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(x);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return no(405, 'Only reading here');
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return no(400, 'No such address'); }
  const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  // Nothing outside the built folder, whatever the address says.
  if (!file.startsWith(root + sep) || file.includes('\0')) return no(404, 'Nothing here');
  const s = await stat(file).catch(() => null);
  if (!s?.isFile()) return no(404, 'Nothing here');
  // The build puts a mark of the content into these names, so they never change.
  const kept = /[\\/]assets[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache';
  const small = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') ? packed.get(file) : undefined;
  const tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}${small ? '-gz' : ''}"`;
  const head = { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': small ?? s.size, ...(small && { 'content-encoding': 'gzip' }), vary: 'accept-encoding', 'cache-control': kept, etag: tag, 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' };
  if (req.headers['if-none-match'] === tag) {
    res.writeHead(304, { etag: tag, 'cache-control': kept });
    return res.end();
  }
  res.writeHead(200, head);
  if (req.method === 'HEAD') return res.end();
  createReadStream(small ? `${file}.gz` : file).on('error', () => res.destroy()).pipe(res);
}

const http = createServer((req, res) => void answer(req, res).catch(() => res.destroy()));
const shut = (e) => {
  console.error(/locked|busy/i.test(e.message) ? 'This realm is open already, perhaps in `npm run dev`. Close it there first, or name another file in REALM_DB.' : `The realm could not be opened: ${e.message}`);
  process.exit(1);
};
await openRealm(http, { file: process.env.REALM_DB || 'data/realm.db', origins: (process.env.REALM_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean), proxied: process.env.REALM_PROXY === '1' }).catch(shut);
mindTheEnd();
linkPhones(http, false, true);
void pack(join(root, 'assets')).catch((e) => console.warn('Files go out as they are:', e.message));
http.listen(Number(process.env.PORT) || 5190, process.env.HOST || undefined, () => console.log(`Ninefold Sky is open on http://localhost:${http.address().port}`));
