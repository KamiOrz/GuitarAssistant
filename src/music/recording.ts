export type ComparisonTrack = 'reference' | 'take';
export type ListenMode = ComparisonTrack | 'both';

export function comparisonTimeline(reference: number, take: number, offset: number) {
  const origin = take > 0 ? Math.min(0, offset) : 0;
  const end = Math.max(reference, take > 0 ? offset + take : 0);
  return {
    origin, duration: Math.max(0, end - origin),
    reference: 0 - origin, take: offset - origin,
  };
}

export function trackStart(position: number, origin: number, duration: number) {
  const offset = Math.max(0, position - origin);
  return offset >= duration ? null : { delay: Math.max(0, origin - position), offset };
}

export function levelDb(samples: Float32Array): number {
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  return Math.max(-90, 10 * Math.log10(energy / Math.max(1, samples.length)));
}

export function firstAttack(samples: Float32Array, rate: number): number | undefined {
  const hop = Math.max(1, Math.round(rate * 0.01));
  const levels: number[] = [];
  for (let i = 0; i + hop <= Math.min(samples.length, rate * 30); i += hop) {
    levels.push(levelDb(samples.subarray(i, i + hop)));
  }
  const limit = Math.max(-50, Math.max(-90, ...levels) - 22);
  const index = levels.findIndex((value, i) => value >= limit && levels[i + 1] >= limit - 8);
  return index < 0 ? undefined : index * hop / rate;
}

const preferredMime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export function recordStream(stream: MediaStream, onStop: (blob: Blob) => void, onError: () => void) {
  const mimeType = preferredMime.find(type => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  recorder.onstop = () => onStop(new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type }));
  recorder.onerror = onError;
  recorder.start(1000);
  return recorder;
}

export function releaseInput(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop());
}

export function calibrationTone(rate: number): Float32Array {
  return Float32Array.from({ length: Math.round(rate * 0.07) }, (_, n) => {
    const seconds = n / rate;
    const fade = Math.sin(Math.PI * seconds / .07);
    return 0.22 * fade ** 2 * Math.sin(2 * Math.PI * (780 * seconds + 9600 * seconds ** 2));
  });
}

export function measuredDelay(input: Float32Array, tone: Float32Array, rate: number, scheduledFrame: number) {
  // Search at a lower sampling density. The chirp is wholly below the resulting Nyquist frequency.
  const step = Math.max(1, Math.floor(rate / 9000));
  let power = 0;
  for (let i = 0; i < tone.length; i += step) power += tone[i] ** 2;
  let best = 0;
  let bestFrame = 0;
  const maxFrame = Math.min(input.length - tone.length, scheduledFrame + rate * 0.7);
  for (let frame = Math.max(0, scheduledFrame); frame <= maxFrame; frame += step) {
    let product = 0, energy = 0;
    for (let i = 0; i < tone.length; i += step) {
      const sample = input[frame + i];
      product += sample * tone[i];
      energy += sample ** 2;
    }
    if (energy < .001) continue;
    const score = Math.abs(product) / Math.sqrt(energy * power);
    if (score > best) { best = score; bestFrame = frame; }
  }
  return best >= 0.48 ? Math.round(1000 * (bestFrame - scheduledFrame) / rate) : undefined;
}
