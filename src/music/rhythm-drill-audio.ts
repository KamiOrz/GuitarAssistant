import { makeClick } from './metronome-audio.ts';

export type RhythmAudioEvent = { tick: number; sound: 'phrase' | 'beat' | 'accent' };

export function createRhythmDrillAudio() {
  let audio: AudioContext | undefined;
  let generation = 0;
  const sources = new Set<AudioBufferSourceNode>();
  const buffers = new Map<RhythmAudioEvent['sound'], AudioBuffer>();

  function stop() {
    generation++;
    for (const source of sources) source.stop();
    sources.clear();
  }

  async function start(events: readonly RhythmAudioEvent[], tickMs: number) {
    stop();
    const run = generation;
    const context = audio ??= new AudioContext();
    try { await context.resume(); }
    catch (error) { if (run === generation) throw error; return undefined; }
    if (generation !== run) return undefined;
    const startAt = context.currentTime + 0.14;
    for (const { tick, sound } of events) {
      let buffer = buffers.get(sound);
      if (!buffer) {
        buffer = makeClick(context, sound === 'phrase' ? 'wood' : 'digital', sound === 'accent' ? 'downbeat' : 'beat');
        buffers.set(sound, buffer);
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => { sources.delete(source); source.disconnect(); };
      sources.add(source);
      source.start(startAt + tick * tickMs / 1000);
    }
    const stamp = context.getOutputTimestamp?.();
    if (stamp?.performanceTime && stamp.contextTime) return stamp.performanceTime + (startAt - stamp.contextTime) * 1000;
    return performance.now() + (startAt - context.currentTime + (context.baseLatency ?? 0) + (context.outputLatency ?? 0)) * 1000;
  }

  function dispose() {
    stop();
    const context = audio;
    audio = undefined;
    buffers.clear();
    if (context) void context.close().catch(() => {});
  }

  return { start, stop, dispose };
}
