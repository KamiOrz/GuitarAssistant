export type Region = { a: number; b: number };
export type BeatGrid = { bpm: number; offset: number };
export const minimumLoop = 0.15;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function snapTime(time: number, grid?: BeatGrid): number {
  if (!grid) return time;
  const beat = 60 / grid.bpm;
  return grid.offset + Math.round((time - grid.offset) / beat) * beat;
}

export function moveBoundary(region: Region, edge: keyof Region, time: number, duration: number, grid?: BeatGrid): Region {
  const snapped = snapTime(time, grid);
  const separation = Math.min(minimumLoop, duration);
  return edge === 'a'
    ? { ...region, a: clamp(snapped, 0, Math.max(0, region.b - separation)) }
    : { ...region, b: clamp(snapped, Math.min(duration, region.a + separation), duration) };
}

export function alignRegion(region: Region, duration: number, grid: BeatGrid): Region {
  const a = clamp(snapTime(region.a, grid), 0, Math.max(0, duration - Math.min(minimumLoop, duration)));
  let b = snapTime(region.b, grid);
  if (b - a < minimumLoop) b += 60 / grid.bpm;
  return moveBoundary({ a, b: duration }, 'b', b, duration);
}

export function playPosition(time: number, duration: number, region?: Region): number {
  if (!region) return clamp(time, 0, duration);
  if (time < region.a) return region.a;
  const length = region.b - region.a;
  return length > 0 ? region.a + (time - region.a) % length : region.a;
}

export function waveformPeaks(audio: AudioBuffer, count = 800): Float32Array {
  const peaks = new Float32Array(count);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  for (let bin = 0; bin < count; bin++) {
    const start = Math.floor(bin * audio.length / count);
    const end = Math.max(start + 1, Math.floor((bin + 1) * audio.length / count));
    const step = Math.max(1, Math.floor((end - start) / 150));
    for (let i = start; i < end; i += step) {
      for (const channel of channels) peaks[bin] = Math.max(peaks[bin], Math.abs(channel[i] ?? 0));
    }
  }
  return peaks;
}

export function audioDemo(context: BaseAudioContext): AudioBuffer {
  const beat = 0.5;
  const length = 12;
  const audio = context.createBuffer(1, context.sampleRate * length, context.sampleRate);
  const samples = audio.getChannelData(0);
  const notes = [57, 60, 62, 64, 62, 60, 57, 52];
  for (let i = 0; i < samples.length; i++) {
    const time = i / audio.sampleRate;
    const index = Math.floor(time / beat);
    const local = time - index * beat;
    const angle = 2 * Math.PI * 440 * 2 ** ((notes[index % notes.length] - 69) / 12) * local;
    const note = 0.52 * (Math.sin(angle) + 0.21 * Math.sin(2 * angle) + 0.13 * Math.sin(3 * angle)) * Math.exp(-9 * local);
    const attack = 0.15 * Math.sin(2 * Math.PI * 1030 * local) * Math.exp(-95 * local);
    samples[i] = (note + attack) * Math.min(1, local * 650, (beat - local) * 450);
  }
  return audio;
}

export function clockText(seconds: number): string {
  const hundredths = Math.round(Math.max(0, seconds) * 100);
  return `${Math.floor(hundredths / 6000)}:${(hundredths % 6000 / 100).toFixed(2).padStart(5, '0')}`;
}
