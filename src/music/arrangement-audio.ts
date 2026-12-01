import { arrangementDrums, arrangementPitch, arrangementTracks, type ArrangementEvent, type ArrangementTimeline, type ArrangementTrack } from './arrangement.ts';
import { encodeArrangementWav } from './arrangement-files.ts';
import { createDrumSample } from './jam-audio.ts';
import { createSampleLoader } from './note-player.ts';
import { pitchFrequency } from './pitch.ts';

export type ArrangementMix = Record<ArrangementTrack, { volume: number; mute: boolean }>;
type MixBus = Record<ArrangementTrack, GainNode>;
type StopNote = () => void;

const speed = (bpm: number) => 60 / bpm / 12;

function buses(context: BaseAudioContext) {
  return Object.fromEntries(arrangementTracks.map((name) => {
    const gain = context.createGain();
    gain.connect(context.destination);
    return [name, gain];
  })) as MixBus;
}

function applyMix(context: BaseAudioContext, tracks: MixBus, mix: ArrangementMix, solo?: ArrangementTrack, smooth = false) {
  for (const track of arrangementTracks) {
    const volume = mix[track].mute || solo && solo !== track ? 0 : mix[track].volume * .35;
    if (smooth) tracks[track].gain.setTargetAtTime(volume, context.currentTime, .008);
    else tracks[track].gain.value = volume;
  }
}

async function prepare(context: BaseAudioContext, events: readonly ArrangementEvent[], loader: ReturnType<typeof createSampleLoader>) {
  const kit = new Map(arrangementDrums.map((drum) => [drum, createDrumSample(context, drum)]));
  const sampleKey = (note: ArrangementEvent) => note.sound + ':' + note.midi;
  const picked = new Map(events.filter(({ sound }) => sound === 'guitar' || sound === 'bass').map((note) => [sampleKey(note), note]));
  const samples = new Map(await Promise.all([...picked].map(async ([key, event]) =>
    [key, await loader.prepare(context, arrangementPitch(event), event.sound === 'bass' ? 'bass' : 'acoustic')] as const)));

  return (event: ArrangementEvent, output: GainNode, at: number, tail: number, done?: () => void): StopNote => {
    const sample = samples.get(sampleKey(event));
    const drum = kit.get(event.sound as typeof arrangementDrums[number]);
    const finish = at + Math.min(tail, sample ? sample.buffer.duration / sample.rate : drum ? drum.duration : tail);
    const gain = context.createGain();
    const volume = event.velocity * (event.sound === 'guitar' ? .64 : event.sound === 'piano' ? .44 : .86);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + Math.min(.008, (finish - at) / 3));
    gain.gain.exponentialRampToValueAtTime(.001, finish);
    gain.connect(output);
    let node: AudioScheduledSourceNode;
    if (!sample && !drum) {
      const oscillator = context.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.value = pitchFrequency(arrangementPitch(event));
      node = oscillator;
    } else {
      const source = context.createBufferSource();
      source.buffer = sample?.buffer ?? drum!;
      source.playbackRate.value = sample?.rate ?? 1;
      node = source;
    }
    node.connect(gain);
    node.onended = () => { node.disconnect(); gain.disconnect(); done?.(); };
    node.start(at);
    node.stop(finish);
    return () => node.stop();
  };
}

export function createArrangementAudio(siteRoot: string, onTick: (tick: number | null) => void, onEnd: () => void) {
  const loader = createSampleLoader(siteRoot);
  let context: AudioContext | undefined;
  let tracks: MixBus | undefined;
  let token = 0;
  let poll: ReturnType<typeof setInterval> | undefined;
  let frame = 0;
  const live = new Set<StopNote>();

  function stop() {
    token++;
    clearInterval(poll);
    cancelAnimationFrame(frame);
    live.forEach((off) => off());
    live.clear();
    onTick(null);
  }

  function mix(value: ArrangementMix, solo?: ArrangementTrack) {
    if (context && tracks) applyMix(context, tracks, value, solo, true);
  }

  async function play(timeline: ArrangementTimeline, bpm: number, from: number, until: number, loop: boolean, currentMix: ArrangementMix, solo?: ArrangementTrack) {
    stop();
    const ticket = token;
    const audio = context ??= new AudioContext();
    tracks ??= buses(audio);
    mix(currentMix, solo);
    const selected = timeline.events.filter(({ at }) => at >= from && at < until);
    const ready = await Promise.all([audio.resume(), prepare(audio, selected, loader)]).catch((error: unknown) => {
      if (ticket === token) throw error;
      return undefined;
    });
    if (!ready || token !== ticket) return false;
    const seconds = speed(bpm);
    const lead = audio.currentTime + .065;
    const duration = (until - from) * seconds;
    let cycle = 0;
    let next = 0;
    function schedule() {
      if (ticket !== token || !selected.length) return;
      const untilTime = audio.currentTime + .1;
      while (loop || cycle === 0) {
        const event = selected[next];
        const at = lead + duration * cycle + (event.at - from) * seconds;
        if (at > untilTime) break;
        if (at >= audio.currentTime) {
          let off: StopNote;
          off = ready![1](event, tracks![event.track], at, Math.min(event.length, until - event.at) * seconds, () => live.delete(off));
          live.add(off);
        }
        next++;
        if (next === selected.length) { next = 0; cycle++; }
      }
    }
    function draw() {
      if (ticket !== token) return;
      const position = (audio.currentTime - lead) / seconds;
      if (!loop && position >= until - from) { stop(); onEnd(); return; }
      if (position >= 0) onTick(from + position % (until - from));
      frame = requestAnimationFrame(draw);
    }
    schedule();
    poll = setInterval(schedule, 25);
    frame = requestAnimationFrame(draw);
    return true;
  }

  function dispose() {
    stop();
    const audio = context;
    context = undefined;
    tracks = undefined;
    loader.clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { play, stop, mix, dispose };
}

export async function renderArrangementWav(siteRoot: string, timeline: ArrangementTimeline, bpm: number, mix: ArrangementMix, solo?: ArrangementTrack) {
  const seconds = speed(bpm);
  const rate = 44100;
  const length = Math.round(timeline.length * seconds * rate);
  if (!length || length > rate * 360) throw new Error('Audio must fit within six minutes.');
  const offline = new OfflineAudioContext(1, length, rate);
  const tracks = buses(offline);
  applyMix(offline, tracks, mix, solo);
  const events = timeline.events.filter((event) => event.at < timeline.length && !mix[event.track].mute && (!solo || event.track === solo));
  const schedule = await prepare(offline, events, createSampleLoader(siteRoot));
  for (const event of events) schedule(event, tracks[event.track], event.at * seconds, Math.min(event.length, timeline.length - event.at) * seconds);
  const rendered = await offline.startRendering();
  return encodeArrangementWav(rendered.getChannelData(0), rate);
}
