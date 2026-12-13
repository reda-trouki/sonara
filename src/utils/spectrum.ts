/** Real-time spectrum helpers for the player's waveform. Pure functions, no native code. */

export interface Spectrum {
  /** 0-1 level per band, low frequencies first. */
  bands: number[];
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i] ?? 0;
      re[i] = re[j] ?? 0;
      re[j] = tr;
      const ti = im[i] ?? 0;
      im[i] = im[j] ?? 0;
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const xr = (re[b] ?? 0) * cr - (im[b] ?? 0) * ci;
        const xi = (re[b] ?? 0) * ci + (im[b] ?? 0) * cr;
        re[b] = (re[a] ?? 0) - xr;
        im[b] = (im[a] ?? 0) - xi;
        re[a] = (re[a] ?? 0) + xr;
        im[a] = (im[a] ?? 0) + xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

/**
 * Turns a block of PCM frames (channels averaged) into `bands` log-spaced levels.
 * Returns null when the block is too short to analyse. Levels are mapped from
 * roughly -70..-15 dB with a gentle treble tilt so highs are visible too.
 */
export function spectrum(channels: readonly { frames: readonly number[] }[], bands: number): Spectrum | null {
  const first = channels[0]?.frames;
  if (!first || first.length < 64) return null;
  let n = 64;
  while (n * 2 <= Math.min(first.length, 1024)) n *= 2;

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (const ch of channels) sum += ch.frames[i] ?? 0;
    const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    re[i] = (sum / channels.length) * hann;
  }
  fft(re, im);

  const half = n / 2;
  // Log-spaced band edges over bins 1..half, each band at least one bin wide.
  const edges: number[] = [1];
  for (let j = 1; j <= bands; j++) {
    const e = Math.round(Math.pow(half, j / bands));
    edges.push(Math.max((edges[j - 1] ?? 1) + 1, e));
  }

  const out: number[] = [];
  for (let j = 0; j < bands; j++) {
    const lo = Math.min(edges[j] ?? 1, half - 1);
    const hi = Math.min(edges[j + 1] ?? half, half);
    let peak = 0;
    for (let b = lo; b < Math.max(hi, lo + 1); b++) {
      const amp = (4 * Math.hypot(re[b] ?? 0, im[b] ?? 0)) / n;
      if (amp > peak) peak = amp;
    }
    const db = 20 * Math.log10(peak + 1e-7) + (j / bands) * 12;
    out.push(Math.min(1, Math.max(0, (db + 70) / 55)));
  }
  return { bands: out };
}
