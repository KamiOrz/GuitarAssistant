import { makeClick } from './metronome-audio.ts';
import { createSampleLoader } from './note-player.ts';
import type { SpelledPitch } from './pitch.ts';

export type RouteArticulation = {
  glideSemitones?: number;
  vibrato?: boolean;
  muted?: boolean;
  softAttack?: boolean;
  harmonic?: boolean;
};
type Options = { bpm: number; subdivision: number; loop: boolean; articulations?: readonly RouteArticulation[] };

export function createRouteAudio(siteRoot: string, onStep: (index: number | null) => void) {
  const samples = createSampleLoader(siteRoot);
  let context: AudioContext | undefined;
  let demo: GainNode;
  let click: GainNode;
  let clickBuffer: AudioBuffer;
  let enabled = { demo: true, click: true };
  let timer: ReturnType<typeof setInterval> | undefined;
  let frame: number | undefined;
  let generation = 0;
  const active = new Set<AudioBufferSourceNode>();

  function sounds(demonstration: boolean, metronome: boolean) {
    enabled = { demo: demonstration, click: metronome };
    if (!context) return;
    demo.gain.setTargetAtTime(demonstration ? 0.63 : 0, context.currentTime, 0.005);
    click.gain.setTargetAtTime(metronome ? 0.52 : 0, context.currentTime, 0.005);
  }

  function stop() {
    generation++;
    clearInterval(timer);
    timer = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    for (const source of active) source.stop();
    active.clear();
    onStep(null);
  }

  async function start(pitches: readonly SpelledPitch[], { bpm, subdivision, loop, articulations }: Options) {
    stop();
    if (pitches.length === 0) return false;
    const request = generation;
    if (!context) {
      context = new AudioContext();
      demo = context.createGain();
      click = context.createGain();
      demo.connect(context.destination);
      click.connect(context.destination);
      clickBuffer = makeClick(context, 'wood', 'beat');
    }
    const audio = context;
    const ready = await Promise.all([
      audio.resume(),
      Promise.all(pitches.map((pitch) => samples.prepare(audio, pitch, 'acoustic'))),
    ]).catch((error: unknown) => {
      if (request === generation) throw error;
      return undefined;
    });
    if (!ready || request !== generation) return false;
    const notes = ready[1];
    sounds(enabled.demo, enabled.click);

    const anchor = audio.currentTime + 0.055;
    const stepDuration = 60 / bpm / subdivision;
    let scheduled = 0;
    let displayed = -1;

    function schedule(buffer: AudioBuffer, rate: number, at: number, length: number, output: GainNode, articulation?: RouteArticulation) {
      const source = audio.createBufferSource();
      const envelope = audio.createGain();
      const end = at + Math.min(buffer.duration / rate, length);
      source.buffer = buffer;
      source.playbackRate.value = rate;
      if (articulation?.glideSemitones) {
        source.playbackRate.setValueAtTime(rate, at + (end - at) * 0.2);
        source.playbackRate.exponentialRampToValueAtTime(rate * 2 ** (articulation.glideSemitones / 12), end);
      } else if (articulation?.vibrato) {
        for (let offset = 0.07; at + offset < end; offset += 0.14) {
          source.playbackRate.linearRampToValueAtTime(rate * 2 ** (0.28 / 12), at + offset);
          if (at + offset + 0.07 < end) source.playbackRate.linearRampToValueAtTime(rate, at + offset + 0.07);
        }
      }
      envelope.gain.setValueAtTime(0, at);
      const attack = articulation?.softAttack ? 0.027 : 0.003;
      envelope.gain.linearRampToValueAtTime(articulation?.softAttack ? 0.58 : 0.82, Math.min(at + attack, end));
      if (articulation?.glideSemitones && end - at > 0.08) envelope.gain.setValueAtTime(0.53, end - 0.05);
      envelope.gain.exponentialRampToValueAtTime(0.001, end);
      const filter = articulation?.muted || articulation?.harmonic ? audio.createBiquadFilter() : null;
      if (filter) {
        filter.type = 'highpass';
        filter.frequency.value = articulation?.muted ? 760 : 360;
        source.connect(filter);
        filter.connect(envelope);
      } else source.connect(envelope);
      envelope.connect(output);
      active.add(source);
      source.onended = () => { active.delete(source); source.disconnect(); filter?.disconnect(); envelope.disconnect(); };
      source.start(at);
      source.stop(end);
    }

    function pump() {
      const now = audio.currentTime;
      while ((loop || scheduled < notes.length) && anchor + scheduled * stepDuration < now + 0.09) {
        const at = anchor + scheduled * stepDuration;
        if (at >= now) {
          const index = scheduled % notes.length;
          const { buffer, rate } = notes[index];
          const articulation = articulations?.[index];
          const duration = articulation?.muted ? 0.055 : stepDuration * (articulation?.glideSemitones ? 1 : 0.91);
          schedule(buffer, rate, at, duration, demo, articulation);
          if (scheduled % subdivision === 0) schedule(clickBuffer, 1, at, 0.035, click);
        }
        scheduled++;
      }
    }

    function draw() {
      const index = Math.floor((audio.currentTime - anchor) / stepDuration);
      if (!loop && index >= notes.length) { stop(); return; }
      if (index >= 0 && index !== displayed) {
        displayed = index;
        onStep(index % notes.length);
      }
      frame = requestAnimationFrame(draw);
    }

    timer = setInterval(pump, 20);
    pump();
    draw();
    return true;
  }

  function dispose() {
    stop();
    const audio = context;
    context = undefined;
    samples.clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { start, stop, sounds, dispose };
}
