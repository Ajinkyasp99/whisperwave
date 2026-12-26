/**
 * Sample-rate conversion between the link rate and whatever the device runs at.
 *
 * Every profile is defined at one fixed rate (`LINK_SAMPLE_RATE`) so that a
 * 44.1 kHz laptop and a 48 kHz phone agree on the chip rate to the last hertz.
 * The device rate only appears at the edges: the transmitter renders at the
 * link rate and is converted here before playback, and the worklet runs the
 * same kernel in streaming form on the microphone before demodulating.
 *
 * The kernel is a Kaiser-windowed sinc sampled on a fine phase grid. It has to
 * stay flat up to 19.8 kHz (the top of the Ghost band) at 44.1 kHz, which
 * rules out anything cheap: linear interpolation droops ~9 dB up there.
 *
 * Keep this in step with `WWResampler` in public/ww-demod.worklet.js.
 */

/** Half-width of the kernel in input samples when not decimating. */
export const RESAMPLE_HALF = 32;
/** Kernel phases per input sample; the nearest one is used. */
export const RESAMPLE_PHASES = 1024;
const KAISER_BETA = 7;

function besselI0(x: number): number {
  let sum = 1;
  let term = 1;
  const q = (x * x) / 4;
  for (let k = 1; k < 40; k++) {
    term *= q / (k * k);
    sum += term;
    if (term < 1e-12 * sum) break;
  }
  return sum;
}

export interface ResampleKernel {
  /** Input samples consumed per output sample. */
  step: number;
  half: number;
  taps: number;
  /** `(RESAMPLE_PHASES + 1) * taps` weights, one row per fractional phase. */
  table: Float32Array;
}

export function designResampler(inRate: number, outRate: number): ResampleKernel {
  const step = inRate / outRate;
  // Decimating needs the cutoff lowered to the output Nyquist, which in input
  // samples means a proportionally wider kernel for the same transition band.
  const scale = Math.min(1, outRate / inRate);
  const half = Math.ceil(RESAMPLE_HALF / scale);
  const taps = 2 * half;
  const cutoff = 0.5 * scale; // cycles per input sample
  const table = new Float32Array((RESAMPLE_PHASES + 1) * taps);
  const i0Beta = besselI0(KAISER_BETA);

  for (let p = 0; p <= RESAMPLE_PHASES; p++) {
    const frac = p / RESAMPLE_PHASES;
    const row = p * taps;
    let sum = 0;
    for (let k = 0; k < taps; k++) {
      // Tap k reads input sample (base - half + 1 + k); x is its distance
      // from the output instant base + frac.
      const x = frac - (k - half + 1);
      const arg = 2 * cutoff * x;
      const sinc = arg === 0 ? 1 : Math.sin(Math.PI * arg) / (Math.PI * arg);
      const r = x / half;
      const w = Math.abs(r) >= 1 ? 0 : besselI0(KAISER_BETA * Math.sqrt(1 - r * r)) / i0Beta;
      const v = 2 * cutoff * sinc * w;
      table[row + k] = v;
      sum += v;
    }
    // Unity gain at DC for every phase, so the fractional position never
    // amplitude-modulates the output.
    const norm = 1 / sum;
    for (let k = 0; k < taps; k++) table[row + k] *= norm;
  }
  return { step, half, taps, table };
}

/**
 * Convert a whole buffer. Output sample j is the input evaluated at time
 * j * inRate / outRate, so the two share a time origin and nothing is delayed.
 */
export function resampleBuffer(input: Float32Array, inRate: number, outRate: number): Float32Array {
  if (inRate === outRate) return input;
  const { step, half, taps, table } = designResampler(inRate, outRate);
  const n = Math.max(0, Math.floor((input.length - 1) / step) + 1);
  const out = new Float32Array(n);
  const len = input.length;
  for (let j = 0; j < n; j++) {
    const t = j * step;
    const base = Math.floor(t);
    const row = Math.round((t - base) * RESAMPLE_PHASES) * taps;
    const first = base - half + 1;
    let acc = 0;
    const k0 = Math.max(0, -first);
    const k1 = Math.min(taps, len - first);
    for (let k = k0; k < k1; k++) acc += input[first + k] * table[row + k];
    out[j] = acc;
  }
  return out;
}
