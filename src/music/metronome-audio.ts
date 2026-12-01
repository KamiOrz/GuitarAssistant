import { nextBeat, type Beat, type BeatSettings } from './beat-clock.ts';

export type ClickVoice = 'wood' | 'digital' | 'cowbell';
export type MetronomeSettings = BeatSettings & { voice: ClickVoice; accent: boolean };
export type BeatPosition = { beat: Beat; step: number; pulse: number };
type ScheduledSettings = MetronomeSettings & { downbeat?: boolean };

type Stroke = 'downbeat' | 'beat' | 'subdivision';
type ScheduledBeat = { beat: Beat; pulse: number; sources: AudioBufferSourceNode[] };

export function makeClick(audio: AudioContext, voice: ClickVoice, stroke: Stroke) {
  const duration = voice === 'cowbell' ? 0.052 : 0.035;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  const downbeat = stroke === 'downbeat';
  const level = downbeat ? 0.76 : stroke === 'beat' ? 0.5 : 0.25;
  const accent = downbeat ? 1.3 : 1;
  for (let index = 0; index < samples.length; index++) {
    const t = index / audio.sampleRate;
    const phase = 2 * Math.PI * t * accent;
    const attack = Math.min(1, t / 0.0015);
    const tail = 1 - t / duration;
    let signal: number;
    if (voice === 'digital') {
      signal = Math.sin(phase * 1150) * Math.exp(-t * 105);
    } else if (voice === 'cowbell') {
      signal = (0.66 * Math.sin(phase * 590) + 0.34 * Math.sin(phase * 845)) * Math.exp(-t * 62);
    } else {
      signal = (0.69 * Math.sin(phase * 740) + 0.31 * Math.sin(phase * 1720) * Math.exp(-t * 120))
        * Math.exp(-t * 160);
    }
    samples[index] = signal * attack * tail * level;
  }
  return buffer;
}

const scheduleAhead = 0.075;
const pumpInterval = 25;

export function createMetronomeAudio(initial: MetronomeSettings, onPosition: (position: BeatPosition | null) => void,
  settingsAtPulse?: (pulse: number) => ScheduledSettings) {
  let settings = initial;
  let volume = 0.7;
  let context: AudioContext | undefined;
  let output: GainNode | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let animation: number | undefined;
  let session = 0;
  let startAt = 0;
  let beats: ScheduledBeat[] = [];
  let displayedAt: number | undefined;
  let displayedStep = -1;
  const buffers = new Map<string, AudioBuffer>();

  function cancel(entry: ScheduledBeat) {
    for (const source of entry.sources) source.stop();
  }

  function stop() {
    session++;
    clearInterval(timer);
    timer = undefined;
    if (animation !== undefined) cancelAnimationFrame(animation);
    animation = undefined;
    for (const entry of beats) cancel(entry);
    beats = [];
    displayedAt = undefined;
    displayedStep = -1;
    onPosition(null);
  }

  function prune(now: number) {
    while (beats.length > 1 && beats[1].beat.at <= now) beats.shift();
  }

  function pump() {
    if (!context || !output || timer === undefined) return;
    const audio = context;
    const now = audio.currentTime;
    prune(now);
    const last = beats.at(-1);
    let pulse = last ? last.pulse + 1 : 0;
    let scheduled: ScheduledSettings = settingsAtPulse?.(pulse) ?? settings;
    let beat = nextBeat(scheduled, startAt, last?.beat);
    while (beat.at < now + scheduleAhead) {
      const sources: AudioBufferSourceNode[] = [];
      for (let step = 0; step < beat.subdivision; step++) {
        const at = beat.at + step * beat.duration / beat.subdivision;
        if (at < now) continue;
        const downbeat = scheduled.downbeat ?? (beat.index === 0);
        const stroke = step ? 'subdivision' : downbeat && scheduled.accent ? 'downbeat' : 'beat';
        const key = `${scheduled.voice}:${stroke}`;
        let buffer = buffers.get(key);
        if (!buffer) {
          buffer = makeClick(audio, scheduled.voice, stroke);
          buffers.set(key, buffer);
        }
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(output);
        source.onended = () => source.disconnect();
        source.start(at);
        sources.push(source);
      }
      beats.push({ beat, pulse, sources });
      prune(now);
      pulse++;
      scheduled = settingsAtPulse?.(pulse) ?? settings;
      beat = nextBeat(scheduled, startAt, beat);
    }
  }

  function renderPosition() {
    if (!context || timer === undefined) return;
    const now = context.currentTime;
    prune(now);
    const current = beats[0];
    const beat = current?.beat;
    if (beat && beat.at <= now) {
      const step = Math.min(beat.subdivision - 1, Math.floor((now - beat.at) / beat.duration * beat.subdivision));
      if (beat.at !== displayedAt || step !== displayedStep) {
        displayedAt = beat.at;
        displayedStep = step;
        onPosition({ beat, step, pulse: current.pulse });
      }
    }
    animation = requestAnimationFrame(renderPosition);
  }

  async function start() {
    if (timer !== undefined) return true;
    const request = ++session;
    const audio = context ??= new AudioContext();
    if (!output) {
      output = audio.createGain();
      output.connect(audio.destination);
    }
    await audio.resume();
    if (request !== session) return false;
    output.gain.value = volume;
    startAt = audio.currentTime + 0.038;
    timer = setInterval(pump, pumpInterval);
    pump();
    renderPosition();
    return true;
  }

  function configure(next: MetronomeSettings) {
    settings = next;
    if (!context || timer === undefined) return;
    const now = context.currentTime;
    prune(now);
    while (beats.length && beats.at(-1)!.beat.at > now) cancel(beats.pop()!);
    pump();
  }

  function setVolume(value: number) {
    volume = value;
    if (!context || !output) return;
    const now = context.currentTime;
    output.gain.setTargetAtTime(volume, now, 0.005);
  }

  function dispose() {
    stop();
    const audio = context;
    context = undefined;
    output = undefined;
    buffers.clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { start, stop, configure, setVolume, dispose };
}
