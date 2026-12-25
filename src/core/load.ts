/** Seconds without a single byte, for the whole game, after which a download is given up. How long one takes does not matter: the line may be slow, and many files share it. */
const SILENCE = 20;
const open = new Set<XMLHttpRequest>();
let quiet = 0;
let watch = 0;

/** Fetches a file of the game. */
export function load(url: string, as: 'arraybuffer'): Promise<ArrayBuffer>;
export function load(url: string, as: 'blob'): Promise<Blob>;
export function load(url: string, as: 'arraybuffer' | 'blob') {
  return new Promise<ArrayBuffer | Blob>((done, fail) => {
    const q = new XMLHttpRequest();
    q.open('GET', url);
    q.responseType = as;
    if (!open.size) quiet = 0;
    open.add(q);
    // Seconds are counted one by one: while the computer is too busy to listen, none go by.
    watch ||= window.setInterval(() => {
      if (++quiet > SILENCE) for (const o of open) o.abort();
    }, 1000);
    q.onprogress = q.onreadystatechange = () => (quiet = 0);
    q.onload = () => (q.status >= 200 && q.status < 300 ? done(q.response) : fail(new Error(`${q.status}`)));
    q.onerror = () => fail(new Error('the line is broken'));
    q.onabort = () => fail(new Error('nothing more arrived'));
    q.onloadend = () => {
      open.delete(q);
      if (open.size) return;
      clearInterval(watch);
      watch = 0;
    };
    q.send();
  });
}
