import type { BeatGrid } from './audio-timeline.ts';

export type AudioAnalysis = { beats: (BeatGrid & { confidence: number })[]; key?: { id: string; confidence: number } };
export const tonalRoots = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const major = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const minor = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlation(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const len = a.length;
  let sumA = 0, sumB = 0, aa = 0, bb = 0, ab = 0;
  for (let i = 0; i < len; i++) {
    sumA += a[i]; sumB += b[i];
    aa += a[i] * a[i]; bb += b[i] * b[i]; ab += a[i] * b[i];
  }
  const denom = Math.sqrt((aa - sumA ** 2 / len) * (bb - sumB ** 2 / len));
  return denom > 1e-9 ? (ab - sumA * sumB / len) / denom : 0;
}

export function analyseAudio(signal: Float32Array, sampleRate: number): AudioAnalysis {
  const hop = Math.round(sampleRate * 0.01);
  const period = hop / sampleRate;
  const count = Math.floor(signal.length / hop);
  const envelope = new Float32Array(count);
  let previous = 0;
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let n = i * hop; n < (i + 1) * hop; n += 2) sum += signal[n] ** 2;
    const level = Math.sqrt(2 * sum / hop);
    envelope[i] = Math.max(0, level - previous * 1.08);
    previous = level;
  }
  const candidates: (BeatGrid & { confidence: number })[] = [];
  if (count >= 200) {
    for (let lag = Math.round(60 / 208 / period); lag <= Math.round(60 / 40 / period); lag++) {
      const confidence = correlation(envelope.subarray(lag), envelope.subarray(0, count - lag));
      if (confidence < 0.14) continue;
      let bestPhase = 0;
      let maximum = 0;
      for (let phase = 0; phase < lag; phase++) {
        let energy = 0;
        for (let frame = phase; frame < count; frame += lag) energy += envelope[frame];
        if (energy > maximum) { maximum = energy; bestPhase = phase; }
      }
      if (maximum > 0.028) candidates.push({ bpm: Math.round(60 / (period * lag) * 10) / 10, offset: bestPhase * period, confidence });
    }
  }
  candidates.sort((a, b) => (b.confidence - a.confidence) + (Math.abs(a.bpm - 120) - Math.abs(b.bpm - 120)) / 1800);
  const beats: AudioAnalysis['beats'] = [];
  for (const candidate of candidates) {
    if (beats.every(other => Math.abs(other.bpm - candidate.bpm) > 4)) beats.push(candidate);
    if (beats.length === 3) break;
  }

  const stride = Math.max(1, Math.floor(sampleRate / 2600));
  const window = Math.floor(sampleRate * 0.3 / stride);
  const chroma = new Float64Array(12);
  const segments = Math.min(70, Math.floor(signal.length / (window * stride)));
  const samples = new Float32Array(window);
  const taper = Array.from({ length: window }, (_, n) => 0.5 - 0.5 * Math.cos(2 * Math.PI * n / (window - 1)));
  let audible = 0;
  for (let segment = 0; segment < segments; segment++) {
    const start = Math.floor(segment * signal.length / segments);
    let energy = 0;
    for (let i = 0; i < window; i++) {
      let sum = 0;
      for (let j = 0; j < stride; j++) sum += signal[start + i * stride + j];
      samples[i] = sum / stride * taper[i];
      energy += samples[i] ** 2;
    }
    if (energy < window * 1e-5) continue;
    audible++;
    for (let midi = 43; midi <= 84; midi++) {
      const coefficient = 2 * Math.cos(2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) * stride / sampleRate);
      let a = 0, b = 0;
      for (const sample of samples) {
        const next = sample + coefficient * a - b;
        b = a; a = next;
      }
      chroma[midi % 12] += Math.max(0, a * a + b * b - coefficient * a * b) / energy;
    }
  }
  const tonal = tonalRoots.flatMap((_, root) => [major, minor].map((template, mode) => ({
    id: `${root}-${mode}`,
    confidence: correlation(template, template.map((_, index) => chroma[(index + root) % 12])),
  }))).sort((a, b) => b.confidence - a.confidence);
  const key = audible >= 3 && tonal[0].confidence > 0.45 && tonal[0].confidence - tonal[1].confidence > 0.025 ? tonal[0] : undefined;
  return { beats, key };
}
