import { makeClick } from './metronome-audio.ts';
import { createSampleLoader } from './note-player.ts';
import { formatPitch } from './pitch.ts';
import {
  nextSequenceTick, type SequenceCursor, type SequenceGroup, type SequenceRange,
  type SequenceSubdivision, type SequenceTick,
} from './three-note-sequences.ts';

type AudioPlan = {
  groups: readonly SequenceGroup[];
  range: SequenceRange;
  group: number;
  bpm: number;
  subdivision: SequenceSubdivision;
  demo: boolean;
  click: boolean;
};

type QueuedTick = { tick: SequenceTick; sources: AudioBufferSourceNode[] };

export function createSequenceAudio(siteRoot: string, onTick: (tick: SequenceTick) => void, onFinish: () => void) {
  const samples = createSampleLoader(siteRoot);
  let audio: AudioContext | undefined;
  let demo: GainNode;
  let click: GainNode;
  let strongClick: AudioBuffer;
  let normalClick: AudioBuffer;
  let plan: AudioPlan;
  let buffers = new Map<string, Awaited<ReturnType<typeof samples.prepare>>>();
  let upcoming: SequenceTick;
  let queue: QueuedTick[] = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  let frame: number | undefined;
  let generation = 0;
  let current: SequenceTick | undefined;

  function cancel(entry: QueuedTick) {
    for (const source of entry.sources) source.stop();
  }

  function stop() {
    generation++;
    clearInterval(timer);
    timer = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    queue.forEach(cancel);
    queue = [];
    current = undefined;
  }

  function sounds(demonstration: boolean, metronome: boolean) {
    if (!audio) return;
    demo.gain.setTargetAtTime(demonstration ? 0.78 : 0, audio.currentTime, 0.005);
    click.gain.setTargetAtTime(metronome ? 0.55 : 0, audio.currentTime, 0.005);
  }

  function schedule(tick: SequenceTick) {
    const sources: AudioBufferSourceNode[] = [];
    if (!audio || tick.at < audio.currentTime || tick.group > plan.range.last) return sources;

    if (tick.step === 0) {
      const source = audio.createBufferSource();
      source.buffer = tick.beat % 4 === 0 ? strongClick : normalClick;
      source.connect(click);
      source.onended = () => source.disconnect();
      source.start(tick.at);
      sources.push(source);
    }

    if (tick.beat >= 0) {
      const { pitch } = plan.groups[tick.group].notes[tick.note];
      const sample = buffers.get(formatPitch(pitch))!;
      const source = audio.createBufferSource();
      const envelope = audio.createGain();
      const end = tick.at + Math.min(sample.buffer.duration / sample.rate, tick.beatDuration / plan.subdivision * 0.9);
      source.buffer = sample.buffer;
      source.playbackRate.value = sample.rate;
      envelope.gain.setValueAtTime(0, tick.at);
      envelope.gain.linearRampToValueAtTime(0.75, tick.at + 0.004);
      envelope.gain.setValueAtTime(0.75, Math.max(tick.at + 0.004, end - 0.045));
      envelope.gain.linearRampToValueAtTime(0, end);
      source.connect(envelope);
      envelope.connect(demo);
      source.onended = () => { source.disconnect(); envelope.disconnect(); };
      source.start(tick.at);
      source.stop(end);
      sources.push(source);
    }
    return sources;
  }

  function advance(tick: SequenceTick) {
    return nextSequenceTick(tick, plan.subdivision, plan.bpm, plan.range);
  }

  function sync() {
    if (!audio) return;
    while (queue.length >= 2 && queue[1].tick.at <= audio.currentTime) queue.shift();
  }

  function pump() {
    if (!audio || timer === undefined) return;
    sync();
    const limit = audio.currentTime + 0.085;
    while (upcoming.at < limit && upcoming.group <= plan.range.last) {
      queue.push({ tick: upcoming, sources: schedule(upcoming) });
      upcoming = advance(upcoming);
      sync();
    }
  }

  function render() {
    if (!audio || timer === undefined) return;
    sync();
    const tick = queue[0]?.tick;
    if (tick && audio.currentTime >= tick.at && tick !== current) {
      current = tick;
      onTick(tick);
    }

    if (upcoming.group > plan.range.last && audio.currentTime >= upcoming.at) {
      stop();
      onFinish();
      return;
    }
    frame = requestAnimationFrame(render);
  }

  async function start(next: AudioPlan, resume?: SequenceCursor) {
    stop();
    const active = generation;
    if (!audio) {
      audio = new AudioContext();
      demo = audio.createGain();
      click = audio.createGain();
      demo.connect(audio.destination);
      click.connect(audio.destination);
      strongClick = makeClick(audio, 'wood', 'downbeat');
      normalClick = makeClick(audio, 'wood', 'beat');
    }
    const context = audio;
    const pitches = new Map(next.groups.flatMap((group) => group.notes).map(({ pitch }) => [formatPitch(pitch), pitch]));
    const prepared = await Promise.all([
      context.resume(),
      Promise.all([...pitches].map(async ([name, pitch]) => [name, await samples.prepare(context, pitch, 'acoustic')] as const)),
    ]).catch((error: unknown) => {
      if (active === generation) throw error;
      return undefined;
    });
    if (!prepared || active !== generation) return false;

    buffers = new Map(prepared[1]);
    plan = next;
    sounds(plan.demo, plan.click);
    upcoming = {
      ...(resume ?? { group: plan.group, note: 0, beat: -4, step: 0 }),
      at: context.currentTime + 0.045,
      beatDuration: 60 / plan.bpm,
    };
    timer = setInterval(pump, 20);
    pump();
    render();
    return true;
  }

  function pause() {
    if (timer === undefined) { stop(); return; }
    sync();
    const now = audio!.currentTime;
    const last = queue[0]?.tick;
    const next = last && last.at <= now ? queue[1]?.tick ?? upcoming : last ?? upcoming;
    stop();
    if (next.beat >= 0 && next.group <= plan.range.last) {
      const { group, note, beat, step } = next;
      return { group, note, beat, step };
    }
  }

  function replaceUpcoming(match: (tick: SequenceTick) => boolean, update: (tick: SequenceTick) => SequenceTick) {
    if (!audio || timer === undefined) return;
    const now = audio.currentTime;
    const index = queue.findIndex(({ tick }) => tick.at > now && match(tick));
    if (index >= 0) {
      const removed = queue.splice(index);
      removed.forEach(cancel);
      upcoming = update(removed[0].tick);
    } else {
      if (match(upcoming)) upcoming = update(upcoming);
    }
    pump();
  }

  function setBpm(bpm: number) {
    if (timer === undefined || plan.bpm === bpm) return;
    plan = { ...plan, bpm };
    replaceUpcoming((tick) => tick.step === 0, (tick) => ({ ...tick, beatDuration: 60 / bpm }));
  }

  function seek(group: number, range: SequenceRange) {
    if (timer === undefined) return false;
    plan = { ...plan, range };
    replaceUpcoming(() => true, (tick) => ({ ...tick, group, note: 0 }));
    return true;
  }

  function dispose() {
    stop();
    const context = audio;
    audio = undefined;
    samples.clear();
    if (context) void context.close().catch(() => {});
  }

  return { start, stop, pause, sounds, seek, setBpm, dispose };
}
