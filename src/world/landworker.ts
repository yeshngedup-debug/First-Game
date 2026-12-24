import { work, type Job } from './heightfield';

// One pair of hands of many that make the land: takes a strip, hands it back.
let ranges = new Float32Array(0);
const send = postMessage as unknown as (message: unknown, transfer: Transferable[]) => void;
addEventListener('message', ({ data }: MessageEvent<{ ranges?: Float32Array<ArrayBuffer>; job?: Job }>) => {
  if (data.ranges) ranges = data.ranges;
  if (!data.job) return;
  const out = work(data.job, ranges);
  send(out, Object.values(out).flatMap((v) => (ArrayBuffer.isView(v) ? [v.buffer as ArrayBuffer] : [])));
});
