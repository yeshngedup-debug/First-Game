// Vite plugin: passes messages between the game on this computer and one phone on the same network.
// Runs inside `npm run dev` and `npm run preview`. Nothing leaves the local network.
import { randomInt } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { WebSocketServer } from 'ws';

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const CODE = /^[a-z2-9]{6}$/;
const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

/** The address of the adapter that reaches the outside. Connecting a UDP socket sends no packets. */
const routed = () =>
  new Promise((done) => {
    const s = createSocket('udp4');
    const end = (v) => {
      try { s.close(); } catch { /* already closed */ }
      done(v);
    };
    s.once('error', () => end(null));
    s.connect(53, '192.0.2.1', () => end(s.address().address));
  });

/** Every address a phone might reach, best guess first. Virtual adapters go last. */
export async function addresses() {
  const first = await routed();
  const rank = (name, ip) => (ip === first ? 0 : /virtual|vmware|vmnet|vbox|vethernet|wsl|docker|hyper|tailscale|zerotier|tun|tap/i.test(name) ? 3 : /wi-?fi|wlan|wlp/i.test(name) ? 1 : 2);
  return Object.entries(networkInterfaces())
    .flatMap(([name, list]) => (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ ip: a.address, r: rank(name, a.address) })))
    .sort((a, b) => a.r - b.r)
    .map((a) => a.ip);
}

/** `alone`: nobody else but the realm answers sockets on this server. */
export function linkPhones(http, secure, alone) {
  if (!http) return;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16384 });
  /** code -> { host, pad, padId, timer } */
  const rooms = new Map();
  const send = (ws, m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));

  http.on('upgrade', (req, socket, head) => {
    let path = '';
    try { path = new URL(req.url, 'http://x').pathname; } catch { /* malformed */ }
    if (path.endsWith('/realm')) return;
    if (!path.endsWith('/phone-link')) {
      // In dev, Vite answers its own sockets. In preview nobody else will.
      if (alone || !path) socket.destroy();
      return;
    }
    // Only pages served from here may connect.
    let from = '';
    try { from = new URL(req.headers.origin).host; } catch { /* no origin */ }
    if (from !== req.headers.host) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => greet(ws));
  });

  function greet(ws) {
    ws.alive = true;
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => ws.terminate());
    const late = setTimeout(() => ws.terminate(), 5000);
    ws.once('message', (raw) => {
      clearTimeout(late);
      let m;
      try { m = JSON.parse(raw); } catch { return ws.terminate(); }
      if (m?.role === 'host') void host(ws, m);
      else if (m?.role === 'pad') pad(ws, m);
      else ws.terminate();
    });
    ws.once('close', () => clearTimeout(late));
  }

  async function host(ws, m) {
    const ips = await addresses();
    if (ws.readyState !== 1) return;
    // A reloaded game asks for its old code, so the phone stays joined.
    let code = typeof m.code === 'string' && CODE.test(m.code) ? m.code : newCode();
    while (rooms.get(code)?.host) code = newCode();
    const room = rooms.get(code) ?? { pad: null, padId: '' };
    clearTimeout(room.timer);
    room.host = ws;
    rooms.set(code, room);
    const port = http.address().port;
    send(ws, { t: 'room', code, urls: ips.map((ip) => `${secure ? 'https' : 'http'}://${ip}:${port}`) });
    send(ws, { t: 'pad', on: !!room.pad });
    send(room.pad, { t: 'host', on: true });
    ws.on('message', (raw) => room.pad?.readyState === 1 && room.pad.send(String(raw)));
    ws.on('close', () => {
      room.host = null;
      send(room.pad, { t: 'host', on: false });
      room.timer = setTimeout(() => {
        rooms.delete(code);
        send(room.pad, { t: 'no', why: 'gone' });
        room.pad?.close();
      }, 60000);
      room.timer.unref();
    });
  }

  function pad(ws, m) {
    const refuse = (why) => {
      send(ws, { t: 'no', why });
      ws.close();
    };
    const room = rooms.get(String(m.code));
    const id = String(m.id ?? '').slice(0, 40);
    if (!room) return refuse('gone');
    if (room.pad) {
      // One player, one phone. The same phone may replace its own dropped connection.
      if (!id || id !== room.padId) return refuse('busy');
      const old = room.pad;
      room.pad = null;
      send(old, { t: 'no', why: 'moved' });
      old.close();
    }
    room.pad = ws;
    room.padId = id;
    send(ws, { t: 'host', on: !!room.host });
    send(room.host, { t: 'pad', on: true });
    ws.on('message', (raw) => room.pad === ws && room.host?.readyState === 1 && room.host.send(String(raw)));
    ws.on('close', () => {
      if (room.pad !== ws) return;
      room.pad = null;
      send(room.host, { t: 'pad', on: false });
    });
  }

  // A phone that walks out of range never says goodbye.
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 2500);
  beat.unref();
  http.on('close', () => clearInterval(beat));
}

export const phoneLink = () => ({
  name: 'phone-link',
  configureServer: (s) => linkPhones(s.httpServer, !!s.config.server.https, false),
  configurePreviewServer: (s) => linkPhones(s.httpServer, !!s.config.preview.https, true),
});
