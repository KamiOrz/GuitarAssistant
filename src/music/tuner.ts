export type PitchEstimate =
  | { kind: 'quiet' | 'weak' | 'unclear' }
  | { kind: 'tone'; frequency: number };

type TuningMeasurement = { kind: 'flat' | 'sharp' | 'tuned' | 'wrongPitch'; frequency: number; cents: number };

export type TunerReading =
  | { kind: 'quiet' | 'settling' }
  | (TuningMeasurement & { held?: true });

const tuningTolerance = 7;
const tuningReleaseTolerance = 10;
export const tunerScale = 50;
const readingHoldMs = 2500;
const trackingHoldMs = 200;
const maxSampleGapMs = 150;
const pitchChangeCents = 13;
const quietRms = 0.00035;
const minimumSignalRms = 0.0008;
const standardSignalRms = 0.004;

export function centsBetween(frequency: number, reference: number) {
  return 1200 * Math.log2(frequency / reference);
}

/** Normalized autocorrelation with local peak interpolation for a single guitar note. */
export function createPitchDetector(sampleRate: number, frameSize: number, strictSingleTone = false) {
  const step = Math.max(1, Math.floor(sampleRate / 11025));
  const rate = sampleRate / step;
  const samples = new Float32Array(Math.floor(frameSize / step));
  const power = new Float64Array(samples.length + 1);
  const firstLag = Math.floor(rate / 700);
  // Include detuned low E and D2 while excluding 50/60 Hz mains hum.
  const lastLag = Math.min(Math.floor(rate / 68), Math.floor(samples.length / 3));
  const curve = new Float64Array(lastLag + 2);
  const window = Float32Array.from(samples, (_, index) => 0.5 - 0.5 * Math.cos(2 * Math.PI * index / (samples.length - 1)));
  const windowSum = window.reduce((sum, value) => sum + value, 0);
  let noiseRms = quietRms;

  function updateNoiseFloor(rms: number) {
    noiseRms += (Math.min(rms, standardSignalRms) - noiseRms) * 0.16;
  }

  function period(lag: number) {
    const before = curve[lag - 1];
    const middle = curve[lag];
    const after = curve[lag + 1];
    return lag + (before - after) / (2 * (before - 2 * middle + after));
  }

  function harmonicAmplitude(lag: number, harmonic = 1) {
    const radians = 2 * Math.PI * harmonic / period(lag);
    let real = 0;
    let imaginary = 0;
    for (let index = 0; index < samples.length; index++) {
      const value = samples[index] * window[index];
      real += value * Math.cos(radians * index);
      imaginary += value * Math.sin(radians * index);
    }
    return 2 * Math.hypot(real, imaginary) / windowSum;
  }

  return function detect(frame: Float32Array): PitchEstimate {
    let mean = 0;
    for (let index = 0; index < samples.length; index++) {
      let value = 0;
      for (let offset = 0; offset < step; offset++) value += frame[index * step + offset];
      samples[index] = value / step;
      mean += samples[index];
    }
    mean /= samples.length;

    for (let index = 0; index < samples.length; index++) {
      samples[index] -= mean;
      power[index + 1] = power[index] + samples[index] * samples[index];
    }

    const totalPower = power[samples.length];
    const rms = Math.sqrt(totalPower / samples.length);
    if (rms < minimumSignalRms) {
      updateNoiseFloor(rms);
      return { kind: rms < quietRms ? 'quiet' : 'weak' };
    }

    for (let lag = firstLag - 1; lag <= lastLag + 1; lag++) {
      let cross = 0;
      const span = samples.length - lag;
      for (let index = 0; index < span; index++) cross += samples[index] * samples[index + lag];
      curve[lag] = 2 * cross / (power[span] + totalPower - power[lag]);
    }

    const peaks: number[] = [];
    let high = 0;
    for (let lag = firstLag; lag <= lastLag; lag++) {
      if (curve[lag] > curve[lag - 1] && curve[lag] >= curve[lag + 1] && curve[lag] >= 0.87) {
        peaks.push(lag);
        high = Math.max(high, curve[lag]);
      }
    }
    const best = peaks.find((lag) => curve[lag] >= high * 0.92);
    if (best === undefined) {
      updateNoiseFloor(rms);
      return { kind: rms < standardSignalRms ? 'weak' : 'unclear' };
    }
    // Learn from the background, never from the decay of a recognizable note.
    if (rms < Math.min(standardSignalRms, noiseRms * 2.2)) return { kind: 'weak' };

    // A louder second harmonic can leave a strong half-period peak. Prefer the
    // full period only when a lower component is also present. Interpolation
    // alone can make a higher note's second peak look stronger.
    const doubled = peaks.find((lag) => Math.abs(lag - 2 * best) <= 2 && curve[lag] - curve[best] >= 0.016);
    const lag = doubled !== undefined && harmonicAmplitude(doubled) >= 0.085 * rms ? doubled : best;
    const frequency = rate / period(lag);
    if (strictSingleTone) {
      const weightedPower = samples.reduce((sum, value, index) => sum + value * value * window[index], 0) / windowSum;
      const partials = Math.min(10, Math.floor(2100 / frequency));
      const fundamental = harmonicAmplitude(lag);
      let explained = fundamental ** 2 / 2;
      for (let harmonic = 2; harmonic <= partials; harmonic++) explained += harmonicAmplitude(lag, harmonic) ** 2 / 2;
      if (fundamental < rms * 0.12 || explained < weightedPower * 0.76) return { kind: 'unclear' };
    }
    return { kind: 'tone', frequency };
  };
}

export function createTuningTracker() {
  let recent: number[] = [];
  let current: { reading: TuningMeasurement; at: number } | undefined;
  let pendingFrequency: number | undefined;
  let lastFrameAt: number | undefined;
  let tracking = false;

  function resetTracking() {
    recent = [];
    pendingFrequency = undefined;
    tracking = false;
  }

  function reset() {
    resetTracking();
    current = undefined;
    lastFrameAt = undefined;
  }

  function track(estimate: PitchEstimate, target: number, now: number): TunerReading {
    if ((lastFrameAt !== undefined && now - lastFrameAt >= maxSampleGapMs)
      || (tracking && current && now - current.at >= trackingHoldMs)) resetTracking();
    if (current && now - current.at >= readingHoldMs) current = undefined;
    lastFrameAt = now;
    const held = current && { ...current.reading, held: true } as const;

    if (estimate.kind !== 'tone') {
      pendingFrequency = undefined;
      if (!tracking) recent = [];
      return held ?? { kind: 'quiet' };
    }

    const frequency = estimate.frequency;
    const previous = recent.at(-1);
    if (previous !== undefined && Math.abs(centsBetween(frequency, previous)) > pitchChangeCents) {
      if (tracking) {
        if (pendingFrequency === undefined || Math.abs(centsBetween(frequency, pendingFrequency)) > pitchChangeCents) {
          pendingFrequency = frequency;
          return held ?? { kind: 'settling' };
        }
        recent = [pendingFrequency];
      } else {
        recent = [];
      }
    }
    pendingFrequency = undefined;
    recent.push(frequency);
    if (recent.length > 4) recent.shift();

    const window = tracking ? recent.slice(-3) : recent;
    const sorted = [...window].sort((a, b) => a - b);
    if (!tracking && (sorted.length < 4 || Math.abs(centsBetween(sorted.at(-1)!, sorted[0])) > 15)) {
      return held ?? { kind: 'settling' };
    }

    const medianPosition = (sorted.length - 1) / 2;
    const smoothed = Math.sqrt(sorted[Math.floor(medianPosition)] * sorted[Math.ceil(medianPosition)]);
    const cents = centsBetween(smoothed, target);
    const tolerance = current?.reading.kind === 'tuned' ? tuningReleaseTolerance : tuningTolerance;
    const kind = Math.abs(cents) > 100 ? 'wrongPitch'
      : Math.abs(cents) <= tolerance ? 'tuned'
      : cents < 0 ? 'flat' : 'sharp';
    const reading = { kind, frequency: smoothed, cents } as const;
    current = { reading, at: now };
    tracking = true;
    return reading;
  }

  return { track, reset };
}
