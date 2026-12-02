import { createSampleLoader } from './note-player.ts';
import { formatPitch, parsePitch, pitchFrequency, semitoneIndex, type SpelledPitch } from './pitch.ts';
import { isFretted, type ExtraInstrument, type VirtualInstrument } from './virtual-instruments.ts';

export type PlaybackInstrument = VirtualInstrument | 'nylon';
type RecordedInstrument = ExtraInstrument | 'nylon';

const recordings: Record<RecordedInstrument, readonly string[]> = {
  nylon: ['D2', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4', 'A4', 'D5', 'G5', 'A5'],
  violin: ['G3', 'C4', 'E4', 'A4', 'C5', 'E5', 'A5', 'C6', 'E6'],
  glockenspiel: ['G5', 'C6', 'G6', 'C7', 'G7', 'C8'],
  xylophone: ['G4', 'C5', 'G5', 'C6', 'G6', 'C7', 'G7', 'C8'],
};
const banks = Object.fromEntries(Object.entries(recordings).map(([instrument, notes]) =>
  [instrument, notes.map(note => parsePitch(note)!)])) as Record<RecordedInstrument, SpelledPitch[]>;

export type InstrumentVoice = { pitch: SpelledPitch; key: string; offset?: number; level?: number; };
type VoiceNode = { source: AudioBufferSourceNode; gain: GainNode; at: number; ends: number; key: string };

export function createInstrumentPlayer(siteRoot: string) {
  let context: AudioContext | undefined;
  let output: GainNode | undefined;
  let volume = 0.8;
  let generation = 0;
  const strings = createSampleLoader(siteRoot, true);
  const buffers = new Map<string, Promise<AudioBuffer>>();
  const active = new Set<VoiceNode>();
  const cues = new Set<ReturnType<typeof setTimeout>>();

  function audioContext() {
    if (context) return context;
    context = new AudioContext();
    output = context.createGain();
    output.gain.value = volume;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.ratio.value = 8;
    output.connect(limiter).connect(context.destination);
    return context;
  }

  async function sample(audio: AudioContext, instrument: PlaybackInstrument, pitch: SpelledPitch) {
    if (instrument !== 'nylon' && isFretted(instrument)) return strings.prepare(audio, pitch, instrument);
    const midi = semitoneIndex(pitch);
    const original = banks[instrument].reduce((closest, candidate) =>
      Math.abs(semitoneIndex(candidate) - midi) < Math.abs(semitoneIndex(closest) - midi) ? candidate : closest);
    const key = `${instrument}-${formatPitch(original)}`;
    let cached = buffers.get(key);
    if (!cached) {
      cached = fetch(`${siteRoot}instrument-audio/${key}.mp3`).then(async response => {
        if (!response.ok) throw new Error('Instrument sample could not load.');
        return audio.decodeAudioData(await response.arrayBuffer());
      });
      buffers.set(key, cached);
      void cached.catch(() => { if (buffers.get(key) === cached) buffers.delete(key); });
    }
    return { buffer: await cached, rate: pitchFrequency(pitch) / pitchFrequency(original) };
  }

  function fade(voice: VoiceNode, time: number) {
    if (voice.ends <= time) return;
    voice.gain.gain.cancelScheduledValues(time);
    voice.gain.gain.setTargetAtTime(0, time, .008);
    voice.ends = time < voice.at ? time : time + .026;
    voice.source.stop(voice.ends);
  }

  async function play<T extends InstrumentVoice>(instrument: PlaybackInstrument, voices: readonly T[], onNote: (voice: T) => void) {
    if (!voices.length) return;
    const token = generation;
    const audio = audioContext();
    const resume = audio.state === 'running' ? undefined : audio.resume();
    const [, decoded] = await Promise.all([resume, Promise.all(voices.map(voice => sample(audio, instrument, voice.pitch)))]);
    if (token !== generation || !output) return;
    const start = audio.currentTime + .011;
    for (const [index, voice] of voices.entries()) {
      const { buffer, rate } = decoded[index];
      const at = start + (voice.offset ?? 0);
      for (const previous of active) {
        if (previous.key === voice.key) fade(previous, at);
      }
      if (active.size >= 24) {
        const oldest = active.values().next().value!;
        fade(oldest, audio.currentTime);
        active.delete(oldest);
      }
      const maxDuration = instrument === 'xylophone' ? .95 : instrument === 'violin' ? 1.55 : 1.7;
      const ends = at + Math.min(maxDuration, buffer.duration / rate);
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const fadeAt = Math.max(at + .006, ends - .075);
      const strength = voice.level ?? .64;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(strength, at + .006);
      gain.gain.setValueAtTime(strength, fadeAt);
      gain.gain.linearRampToValueAtTime(0, ends);
      source.connect(gain).connect(output);
      const item = { source, gain, at, ends, key: voice.key };
      active.add(item);
      source.onended = () => { active.delete(item); source.disconnect(); gain.disconnect(); };
      source.start(at);
      source.stop(ends);
      const cue = setTimeout(() => {
        cues.delete(cue);
        if (token === generation) onNote(voice);
      }, Math.max(0, 1000 * (at - audio.currentTime)));
      cues.add(cue);
    }
  }

  function prepare(instrument: PlaybackInstrument, pitches: readonly SpelledPitch[]) {
    const audio = audioContext();
    void Promise.allSettled(pitches.map(pitch => sample(audio, instrument, pitch)));
  }

  function resume() {
    if (context && context.state !== 'running') void context.resume().catch(() => {});
  }

  function stop() {
    generation++;
    for (const cue of cues) clearTimeout(cue);
    cues.clear();
    if (context) for (const voice of active) fade(voice, context.currentTime);
    active.clear();
  }

  function setVolume(next: number) {
    volume = next;
    if (context && output) output.gain.setTargetAtTime(next, context.currentTime, .012);
  }

  function dispose() {
    stop();
    void context?.close().catch(() => {});
    context = undefined;
    output = undefined;
    buffers.clear();
    strings.clear();
  }

  return { play, prepare, resume, stop, setVolume, dispose };
}
