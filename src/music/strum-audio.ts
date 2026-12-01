import { makeClick } from './metronome-audio.ts';
import { createSampleLoader } from './note-player.ts';
import type { SpelledPitch } from './pitch.ts';
import { strumBeat, strumDivisions, strumStringOrder, type StrumBar, type StrumCell, type StrumDivision } from './strum-pattern.ts';

export type StrumCursor = { pulse: number; step: number };
export type StrumPosition = ReturnType<typeof strumBeat> & StrumCursor;
export type StrumPlan = {
  bars: readonly StrumBar[];
  division: StrumDivision;
  strings: readonly (SpelledPitch | null)[];
  meter: number;
  bpm: number;
  countIn: number;
  first: number;
  last: number;
};

export function createStrumAudio(root: string, onPosition: (position: StrumPosition) => void) {
  const samples = createSampleLoader(root);
  const active = new Set<AudioBufferSourceNode>();
  let context: AudioContext | undefined;
  let click: GainNode;
  let demo: GainNode;
  let accentClick: AudioBuffer;
  let regularClick: AudioBuffer;
  let timer: ReturnType<typeof setInterval> | undefined;
  let frame: number | undefined;
  let request = 0;
  let next: StrumCursor = { pulse: 0, step: 0 };
  let queued: { at: number; position: StrumPosition }[] = [];
  let demoOn = true;
  let clickOn = true;

  function sound(showDemo: boolean, showClick: boolean) {
    demoOn = showDemo;
    clickOn = showClick;
    if (!context) return;
    demo.gain.setTargetAtTime(demoOn ? 0.8 : 0, context.currentTime, 0.005);
    click.gain.setTargetAtTime(clickOn ? 0.52 : 0, context.currentTime, 0.005);
  }

  function stop() {
    request++;
    clearInterval(timer);
    timer = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    active.forEach((source) => source.stop());
    active.clear();
    queued = [];
  }

  function note(audio: AudioContext, sample: { buffer: AudioBuffer; rate: number }, at: number, duration: number, level: number, output: GainNode, mute = false) {
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    const end = at + Math.min(duration, sample.buffer.duration / sample.rate);
    source.buffer = sample.buffer;
    source.playbackRate.value = sample.rate;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + Math.min(0.003, (end - at) / 3));
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    const filter = mute ? audio.createBiquadFilter() : null;
    if (filter) {
      filter.type = 'highpass';
      filter.frequency.value = 780;
      source.connect(filter);
      filter.connect(gain);
    } else source.connect(gain);
    gain.connect(output);
    active.add(source);
    source.onended = () => { active.delete(source); source.disconnect(); filter?.disconnect(); gain.disconnect(); };
    source.start(at);
    source.stop(end);
  }

  async function start(plan: StrumPlan, origin: StrumCursor = { pulse: 0, step: 0 }) {
    stop();
    const generation = request;
    if (!context) {
      context = new AudioContext();
      click = context.createGain();
      demo = context.createGain();
      click.connect(context.destination);
      demo.connect(context.destination);
      accentClick = makeClick(context, 'wood', 'downbeat');
      regularClick = makeClick(context, 'wood', 'beat');
    }
    const audio = context;
    const strings = await Promise.all([
      audio.resume(),
      Promise.all(plan.strings.map((pitch) => pitch ? samples.prepare(audio, pitch, 'acoustic') : null)),
    ]).then((result) => result[1]).catch((error: unknown) => {
      if (generation === request) throw error;
      return undefined;
    });
    if (!strings || generation !== request) return false;
    sound(demoOn, clickOn);

    const offsets = strumDivisions[plan.division];
    const duration = 60 / plan.bpm;
    const anchor = audio.currentTime + 0.05;
    const originOffset = origin.pulse < plan.countIn ? 0 : offsets[origin.step];
    next = { ...origin };

    function strum(cell: StrumCell, at: number, window: number) {
      const ordered = strumStringOrder(strings!, cell.stroke);
      const muted = cell.stroke === 'mute';
      const spacing = Math.min(muted ? 0.004 : 0.012, window / 18);
      for (const [index, sample] of ordered.entries()) {
        note(audio, sample, at + index * spacing, muted ? 0.045 : Math.min(0.73, window * 0.95),
          (cell.accent ? 0.62 : 0.36) / Math.sqrt(ordered.length), demo, muted);
      }
    }

    function pump() {
      const now = audio.currentTime;
      while (true) {
        const beat = strumBeat(plan.bars, plan.meter, next.pulse, plan.countIn, plan.first, plan.last);
        const offset = beat.count ? 0 : offsets[next.step];
        const at = anchor + (next.pulse - origin.pulse + offset - originOffset) * duration;
        if (at > now + 0.09) break;
        if (at >= now) {
          if (next.step === 0) {
            const accented = beat.count ? beat.count === 1 : beat.beat === 0;
            note(audio, { buffer: accented ? accentClick : regularClick, rate: 1 }, at, 0.035, 1, click);
          }
          if (!beat.count) strum(beat.cells[beat.beat * offsets.length + next.step], at,
            ((offsets[next.step + 1] ?? 1) - offset) * duration);
          queued.push({ at, position: { ...beat, ...next } });
        }
        next = beat.count || next.step === offsets.length - 1
          ? { pulse: next.pulse + 1, step: 0 } : { pulse: next.pulse, step: next.step + 1 };
      }
    }

    function render() {
      let latest;
      while (queued.length && queued[0].at <= audio.currentTime) latest = queued.shift();
      if (latest) onPosition(latest.position);
      frame = requestAnimationFrame(render);
    }
    timer = setInterval(pump, 20);
    pump();
    render();
    return true;
  }

  function pause(): StrumCursor {
    const now = context?.currentTime ?? 0;
    const upcoming = queued.find(({ at }) => at > now)?.position ?? next;
    const cursor = { pulse: upcoming.pulse, step: upcoming.step };
    stop();
    return cursor;
  }

  function dispose() {
    stop();
    const audio = context;
    context = undefined;
    samples.clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { start, stop, pause, sound, dispose };
}
