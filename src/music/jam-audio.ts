import { parseChordSymbol } from './chord-symbol.ts';
import { findChordVoicings } from './chord-voicings.ts';
import { jamBassNotes, jamFrame, jamGrooves, jamOffset, type Drum, type DrumGrid, type JamBass, type JamGuitar, type JamHarmony, type JamStyle } from './jam-track.ts';
import { createSampleLoader } from './note-player.ts';
import { formatPitch, type SpelledPitch } from './pitch.ts';

export type JamPlan = JamHarmony & { bpm: number; style: JamStyle; drums: DrumGrid; guitar: JamGuitar; bass: JamBass };
export type JamTrackName = Drum | 'guitar' | 'bass';
export type JamPosition = { bar: number; step: number };

const drums = ['kick', 'snare', 'hat'] as const;
const tracks = [...drums, 'guitar', 'bass'] as const;
const levels: Record<JamTrackName, number> = { kick: 0.57, snare: 0.43, hat: 0.24, guitar: 0.66, bass: 0.65 };

export function createDrumSample(audio: BaseAudioContext, name: Drum) {
  const duration = name === 'kick' ? 0.26 : name === 'snare' ? 0.15 : 0.075;
  const buffer = audio.createBuffer(1, Math.ceil(duration * audio.sampleRate), audio.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 17;
  let previous = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / audio.sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    const high = (noise - previous) * 0.5;
    const envelope = Math.min(1, t * 650);
    if (name === 'kick') data[i] = Math.sin(2 * Math.PI * (47 * t + 1.55 * (1 - Math.exp(-t * 52)))) * Math.exp(-t * 18) * envelope;
    else if (name === 'snare') data[i] = (0.7 * high + 0.3 * Math.sin(2 * Math.PI * 184 * t) * Math.exp(-t * 46)) * Math.exp(-t * 28) * envelope;
    else data[i] = high * Math.exp(-t * 68) * envelope;
    previous = noise;
  }
  return buffer;
}

export function createJamAudio(siteRoot: string, onPosition: (position: JamPosition | null) => void) {
  const loader = createSampleLoader(siteRoot);
  const nodes = new Set<AudioBufferSourceNode>();
  let audio: AudioContext | undefined;
  let trackGains: Record<JamTrackName, GainNode>;
  let kit: Record<Drum, AudioBuffer>;
  let enabled = new Set<JamTrackName>(tracks);
  let timer: ReturnType<typeof setInterval> | undefined;
  let frame: number | undefined;
  let generation = 0;

  function stop() {
    generation++;
    clearInterval(timer);
    timer = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    nodes.forEach((node) => node.stop());
    nodes.clear();
    onPosition(null);
  }

  function mix(value: ReadonlySet<JamTrackName>) {
    enabled = new Set(value);
    if (!audio) return;
    tracks.forEach((track) => trackGains[track].gain.setTargetAtTime(enabled.has(track) ? levels[track] : 0, audio!.currentTime, 0.007));
  }

  async function start(plan: JamPlan) {
    stop();
    const request = generation;
    if (!audio) {
      audio = new AudioContext();
      const context = audio;
      trackGains = Object.fromEntries(tracks.map((name) => {
        const gain = context.createGain();
        gain.connect(context.destination);
        return [name, gain];
      })) as Record<JamTrackName, GainNode>;
      kit = Object.fromEntries(drums.map((name) => [name, createDrumSample(context, name)])) as Record<Drum, AudioBuffer>;
    }
    const context = audio;
    const resume = context.resume();
    const groove = jamGrooves[plan.style];
    const period = plan.every ? plan.every * 12 : plan.custom.length || (plan.progression === 'blues' ? 12 : 4);
    const arrangement = Array.from({ length: period + 1 }, (_, index) => jamFrame(plan, index).symbol);
    const symbols = [...new Set(arrangement)];
    const baseGuitar = new Map(symbols.map((symbol) => {
      const chord = parseChordSymbol(symbol)!;
      const picked = findChordVoicings(chord, { fretCount: 20, position: 'any', maxSpan: 4, allowBarre: true, completeOnly: false })[0];
      const pitches = picked?.pitches.filter((pitch): pitch is SpelledPitch => pitch !== null)
        ?? chord.tones.slice(0, 6).map(({ pitch }) => ({ ...pitch, octave: pitch.octave - 1 }));
      return [symbol, pitches];
    }));
    const bars = arrangement.slice(0, -1).map((symbol, index) => ({
      guitar: baseGuitar.get(symbol)!,
      bass: jamBassNotes(symbol, arrangement[index + 1], plan.bass),
    }));
    const unique = (group: readonly SpelledPitch[]) => new Map(group.map((note) => [formatPitch(note), note]));
    const prepare = async (group: readonly SpelledPitch[], instrument: 'acoustic' | 'bass') => new Map(await Promise.all(
      [...unique(group)].map(async ([name, pitch]) => [name, await loader.prepare(context, pitch, instrument)] as const)));
    const ready = await Promise.all([
      resume, prepare(bars.flatMap(({ guitar }) => guitar), 'acoustic'), prepare(bars.flatMap(({ bass }) => bass), 'bass'),
    ]).catch((error: unknown) => {
      if (request === generation) throw error;
      return undefined;
    });
    if (!ready || request !== generation) return false;
    const [, guitarBank, bassBank] = ready;
    const beat = 60 / plan.bpm;
    const anchor = context.currentTime + 0.06;
    let next = 0;
    let displayed = -1;
    const timeline = (position: number) => anchor + (Math.floor(position / 16) * 4 + jamOffset(position % 16, groove.swing)) * beat;
    mix(enabled);

    function play(name: JamTrackName, buffer: AudioBuffer, rate: number, at: number, length: number, volume = 1) {
      const node = context.createBufferSource();
      const gain = context.createGain();
      const end = at + Math.min(length, buffer.duration / rate);
      node.buffer = buffer;
      node.playbackRate.value = rate;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.004, (end - at) / 3));
      gain.gain.setValueAtTime(volume, Math.max(at + Math.min(0.004, (end - at) / 3), end - 0.045));
      gain.gain.linearRampToValueAtTime(0.001, end);
      node.connect(gain);
      gain.connect(trackGains[name]);
      nodes.add(node);
      node.onended = () => { nodes.delete(node); node.disconnect(); gain.disconnect(); };
      node.start(at);
      node.stop(end);
    }

    function pump() {
      const now = context.currentTime;
      while (timeline(next) < now + 0.095) {
        const at = timeline(next);
        const step = next % 16;
        if (at >= now) {
          const bar = bars[Math.floor(next / 16) % bars.length];
          for (const voice of drums) if (plan.drums[voice].includes(step)) play(voice, kit[voice], 1, at, kit[voice].duration);
          const guitarIndex = groove.guitar.indexOf(step);
          if (guitarIndex >= 0) {
            const notes = plan.guitar === 'arp' ? [bar.guitar[guitarIndex % bar.guitar.length]] : bar.guitar;
            notes.forEach((pitch, index) => {
              const sample = guitarBank.get(formatPitch(pitch))!;
              play('guitar', sample.buffer, sample.rate, at + index * 0.014, beat * 0.78, 0.66 / Math.sqrt(notes.length));
            });
          }
          const bassSteps = plan.bass === 'walk' ? [0, 4, 8, 12] : groove.bass;
          const bassIndex = bassSteps.indexOf(step);
          if (bassIndex >= 0) {
            const sample = bassBank.get(formatPitch(bar.bass[bassIndex % bar.bass.length]))!;
            play('bass', sample.buffer, sample.rate, at, beat * 0.89, 0.85);
          }
        }
        next++;
      }
    }

    function draw() {
      const now = context.currentTime;
      if (now >= anchor) {
        const bar = Math.floor((now - anchor) / (4 * beat));
        let position = bar * 16 + 15;
        while (position > bar * 16 && timeline(position) > now) position--;
        if (position !== displayed) {
          displayed = position;
          onPosition({ bar, step: position % 16 });
        }
      }
      frame = requestAnimationFrame(draw);
    }

    timer = setInterval(pump, 25);
    pump();
    draw();
    return true;
  }

  function dispose() {
    stop();
    loader.clear();
    const context = audio;
    audio = undefined;
    if (context) void context.close().catch(() => {});
  }

  return { start, stop, mix, dispose };
}
