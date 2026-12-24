import { analyse, type Analysis } from './beats';

export interface Ask { left: Float32Array; right: Float32Array | null; rate: number; bpm?: number }
export interface Told extends Analysis { left16: Int16Array; right16: Int16Array | null }

/** Half the memory, which matters on a tablet with two whole tracks. */
const small = (x: Float32Array) => { const y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.max(-1, Math.min(1, x[i]!)) * 32767; return y; };

self.onmessage = ({ data }: MessageEvent<Ask>) => {
  const left16 = small(data.left), right16 = data.right ? small(data.right) : null;
  const told: Told = { ...analyse(data.left, data.right, data.rate, data.bpm), left16, right16 };
  (self as unknown as Worker).postMessage(told, [left16.buffer, ...(right16 ? [right16.buffer] : []), told.low.buffer, told.high.buffer]);
};
