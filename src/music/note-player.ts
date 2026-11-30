import type { Instrument } from './fretboard.ts';
import { parsePitch, pitchFrequency, semitoneIndex, type SpelledPitch } from './pitch.ts';

function sampleBank(notes: readonly string[]) {
  return notes.map((name) => {
    const pitch = parsePitch(name)!;
    return {
      fileNote: name.replace('#', 's'),
      index: semitoneIndex(pitch),
      frequency: pitchFrequency(pitch),
    };
  });
}

const samples = {
  acoustic: sampleBank(['E2', 'A2', 'D3', 'G3', 'C4', 'G4', 'C5', 'G5', 'C6']),
  electric: sampleBank(['C2', 'F2', 'A2', 'E3', 'G3', 'B3', 'E4', 'G4', 'B4', 'D5', 'G#5', 'C#6']),
  ukulele: sampleBank(['C4', 'D4', 'G4', 'B4', 'D#5', 'G5', 'C6']),
  bass: sampleBank(['B1', 'E2', 'A2', 'D3', 'G3', 'C4', 'D4']),
};

// Median offsets measured after the attack of the bundled reference samples.
const referenceOffsets: Partial<Record<string, number>> = {
  'acoustic-E2': 8,
  'acoustic-G3': -9,
  'electric-G3': 8,
};
// This recording's A2 drifts after the attack. Pitch-shift the steadier F2 instead.
const electricReferenceSamples = samples.electric.filter((sample) => sample.fileNote !== 'A2');

export function createNotePlayer(siteRoot: string, { tuningReference = false } = {}) {
  let context: AudioContext | undefined;
  const buffers = new Map<string, Promise<AudioBuffer>>();
  let active: { source: AudioBufferSourceNode; envelope: GainNode } | undefined;
  let request = 0;

  function stop() {
    request++;
    if (!context || !active) return;

    const now = context.currentTime;
    const { source, envelope } = active;
    active = undefined;
    envelope.gain.cancelScheduledValues(now);
    envelope.gain.setTargetAtTime(0, now, 0.004);
    source.stop(now + 0.02);
  }

  function load(audio: AudioContext, url: string): Promise<AudioBuffer> {
    const cached = buffers.get(url);
    if (cached) return cached;

    const loading = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error('Instrument sample is unavailable.');
      return audio.decodeAudioData(await response.arrayBuffer());
    });
    buffers.set(url, loading);
    void loading.catch(() => {
      if (buffers.get(url) === loading) buffers.delete(url);
    });
    return loading;
  }

  async function play(pitch: SpelledPitch, instrument: Instrument, onEnded?: () => void) {
    stop();
    const currentRequest = request;
    const audio = context ??= new AudioContext();
    const index = semitoneIndex(pitch);
    const bank = tuningReference && instrument === 'electric' ? electricReferenceSamples : samples[instrument];
    const sample = bank.reduce(
      (closest, candidate) => Math.abs(candidate.index - index) < Math.abs(closest.index - index) ? candidate : closest,
    );
    const sampleName = `${instrument}-${sample.fileNote}`;

    let buffer: AudioBuffer;
    try {
      // Resume from the click or keyboard gesture, before the sample fetch resolves.
      const ready = audio.state === 'running' ? undefined : audio.resume();
      [, buffer] = await Promise.all([ready, load(audio, `${siteRoot}fretboard-audio/${sampleName}.mp3`)]);
    } catch (error) {
      if (currentRequest === request) throw error;
      return;
    }
    if (currentRequest !== request) return;

    const source = audio.createBufferSource();
    const envelope = audio.createGain();
    const now = audio.currentTime;
    const sampleOffset = tuningReference ? referenceOffsets[sampleName] ?? 0 : 0;
    const rate = pitchFrequency(pitch) / (sample.frequency * 2 ** (sampleOffset / 1200));
    const end = now + Math.min(1.45, buffer.duration / rate);
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(rate, now);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.75, now + 0.003);
    envelope.gain.setValueAtTime(0.75, end - 0.055);
    envelope.gain.linearRampToValueAtTime(0, end);
    source.connect(envelope);
    envelope.connect(audio.destination);
    const note = { source, envelope };
    active = note;
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
      if (active === note) {
        active = undefined;
        onEnded?.();
      }
    };
    source.start(now);
    source.stop(end);
  }

  function dispose() {
    stop();
    const audio = context;
    context = undefined;
    buffers.clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { play, stop, dispose };
}
