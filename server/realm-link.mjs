// Opens the shared realm on a web server, under the path /realm: in `npm run dev`, in `npm run preview`, and in server/host.mjs.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { WebSocketServer } from 'ws';
import { addresses } from './phone-link.mjs';

/** One file, one realm. Vite starts its server anew when its settings change, and the old realm has to be put away first. */
const open = (globalThis.__ninefoldRealms ??= new Map());

/**
 * `file`: where the realm is kept. `origins`: pages from elsewhere that may come in, besides those served from here.
 * `proxied`: a proxy stands in front, and says who is calling.
 */
export async function openRealm(http, { file = ':memory:', origins = [], proxied = false, calm = false } = {}) {
  // Read only when needed, by its own address, so that the build tool does not pack it into its settings.
  const { Realm } = await import(new URL('./realm.mjs', import.meta.url).href);
  if (file !== ':memory:') {
    file = resolve(file);
    open.get(file)?.close();
    mkdirSync(dirname(file), { recursive: true });
  }
  const realm = new Realm({ file, calm });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

  http.on('upgrade', (req, socket, head) => {
    let path = '';
    try { path = new URL(req.url, 'http://x').pathname; } catch { /* malformed */ }
    if (!path.endsWith('/realm') || closed) return;
    // Only the game's own pages may connect, or any website could play in the name of whoever visits it.
    let from = '', whole = '';
    try { ({ host: from, origin: whole } = new URL(req.headers.origin)); } catch { /* no origin */ }
    if (from !== req.headers.host && !origins.includes(whole)) return socket.destroy();
    const said = proxied && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim();
    wss.handleUpgrade(req, socket, head, (ws) => greet(ws, said || req.socket.remoteAddress || ''));
  });

  function greet(ws, ip) {
    ws.alive = true;
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => ws.terminate());
    const link = {
      send(s) {
        if (ws.readyState !== 1) return;
        // Whoever cannot keep up would hear of the world a minute late. Better to come in anew.
        if (ws.bufferedAmount > 2_000_000) return ws.terminate();
        ws.send(s);
      },
      close: () => ws.close(),
    };
    let seat = null, asked = false;
    const late = setTimeout(() => ws.terminate(), 10_000);
    const no = (why) => {
      link.send(JSON.stringify({ t: 'no', why }));
      ws.close();
    };
    ws.on('message', async (raw) => {
      let m;
      try { m = JSON.parse(raw); } catch { return ws.terminate(); }
      try {
        if (seat) return realm.hear(seat, m);
        if (asked) return;
        asked = true;
        clearTimeout(late);
        const got = await realm.enter(link, m, ip);
        if (got.no) return no(got.no);
        // The line may have broken while the word was being checked.
        if (ws.readyState !== 1) return realm.leave(got.seat);
        seat = got.seat;
        // Whoever sits at this very computer is told where the others find it.
        if (!proxied && /^(::1|(::ffff:)?127\.)/.test(ip)) {
          const port = http.address()?.port;
          link.send(JSON.stringify({ t: 'home', l: (await addresses()).slice(0, 2).map((a) => `http://${a}:${port}`) }));
        }
      } catch (e) {
        // One strange message must not bring the world down for everybody.
        console.error('[realm]', e);
        if (!seat) no('error');
      }
    });
    ws.on('close', () => {
      clearTimeout(late);
      if (seat && !closed) realm.leave(seat);
    });
  }

  const run = (f) => () => {
    try { f(); } catch (e) { console.error('[realm]', e); }
  };
  const beat = setInterval(run(() => realm.tick()), 100);
  // Whoever has lost the network never says goodbye.
  const pulse = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 5000);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(beat);
    clearInterval(pulse);
    if (open.get(file) === me) open.delete(file);
    run(() => realm.close())();
    for (const ws of wss.clients) ws.terminate();
  };
  const me = { realm, close };
  if (file !== ':memory:') open.set(file, me);
  http.on('close', close);
  return me;
}

/** Closes every realm in order when the program is told to end, so that nothing of the last seconds is lost. */
let minded = false;
export function mindTheEnd() {
  if (minded) return;
  minded = true;
  const end = () => {
    for (const r of [...open.values()]) r.close();
  };
  process.once('exit', end);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => {
    end();
    process.exit(0);
  });
}

export const realmLink = ({ file = 'data/realm.db' } = {}) => {
  const start = async (server) => {
    if (!server.httpServer) return;
    try {
      await openRealm(server.httpServer, { file });
      mindTheEnd();
    } catch (e) {
      server.config.logger.error(/locked|busy/i.test(e.message) ? '  The realm is open in another window already. Players have to join it there.' : `  The realm could not be opened: ${e.message}\n  It needs Node.js 22.18 or newer.`);
    }
  };
  return { name: 'realm-link', configureServer: start, configurePreviewServer: start };
};
