import { clamp } from '../core/math';
import type { Crew, Painted, Raw } from './heightfield';

/** Shares the making of the land between the processor's cores. Undefined where there are no threads to be had. */
export function hire(): (Crew & { dismiss(): void }) | undefined {
  if (typeof Worker === 'undefined') return undefined;
  const hands = Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 2, 2, 8) }, () => new Worker(new URL('./landworker.ts', import.meta.url), { type: 'module' }));
  let told: Float32Array | undefined;
  return {
    run(ranges, jobs, done) {
      if (told !== ranges) for (const w of hands) w.postMessage({ ranges });
      told = ranges;
      return new Promise((resolve, reject) => {
        let [next, finished] = [0, 0];
        const give = (w: Worker) => {
          if (next >= jobs.length) return;
          const job = jobs[next++]();
          w.postMessage({ job }, 'paint' in job ? Object.values(job.paint).flatMap((v) => (ArrayBuffer.isView(v) ? [v.buffer as ArrayBuffer] : [])) : []);
        };
        for (const w of hands) {
          w.onmessage = ({ data }: MessageEvent<Raw | Painted>) => {
            done(data, ++finished / jobs.length);
            if (finished === jobs.length) resolve();
            else give(w);
          };
          w.onerror = (e) => reject(new Error(e.message || 'a land worker failed'));
          give(w);
        }
      });
    },
    dismiss() {
      for (const w of hands) w.terminate();
    },
  };
}
