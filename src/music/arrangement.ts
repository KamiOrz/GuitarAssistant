import { shiftKey, type Key } from './capo.ts';
import { transposeProgression } from './chord-progression.ts';
import { parseChordSymbol, type ChordDefinition } from './chord-symbol.ts';
import { findChordVoicings, type Voicing } from './chord-voicings.ts';
import { instruments } from './fretboard.ts';
import { jamBassNotes, jamGrooves, type Drum, type DrumGrid, type JamBass } from './jam-track.ts';
import { pitchFromMidi } from './note-reference.ts';
import { semitoneIndex, type SpelledPitch } from './pitch.ts';
import { rhythmMeters, type RhythmMeter } from './rhythm-drill.ts';

export const arrangementTracks = ['drums', 'bass', 'harmony', 'midi'] as const;
export const arrangementDrums = ['kick', 'snare', 'hat'] as const;
export type ArrangementTrack = typeof arrangementTracks[number];
export type HarmonyVoice = 'strum' | 'arp' | 'piano';
export type VoiceLeading = 'compact' | 'connected';
export type ArrangementPosition = 'any' | 'open' | 'upper';
export type ArrangementSection = { name: string; body: string; repeats: number; fill: boolean; grid: DrumGrid };
export type ArrangementInput = {
  bpm: number; meter: RhythmMeter; sections: ArrangementSection[]; harmony: HarmonyVoice; bass: JamBass;
  leading: VoiceLeading; position: ArrangementPosition; voicings: Readonly<Record<string, string>>; midi?: MidiReference;
};
export type ArrangementEvent = {
  track: ArrangementTrack; at: number; length: number; midi: number; velocity: number; sound: 'piano' | 'guitar' | 'bass' | Drum;
};
export type MidiReference = { name: string; events: ArrangementEvent[]; length: number; bpm: number; meter?: RhythmMeter };
export type InputChord = { symbol: string; chord?: ChordDefinition; ticks: number };
export type ArrangementBar = { name: string; chords: InputChord[]; section: number; number: number; grid: DrumGrid; fill: boolean };
export const midiDrums: Record<Drum, number> = { kick: 36, snare: 38, hat: 42 };

export function defaultArrangement() {
  return {
    bpm: 92, meter: '4/4', sections: [
      { name: 'A', body: 'G | D/F♯ | Em | C', repeats: 2, fill: false, grid: jamGrooves.pop.drums },
      { name: 'B', body: 'Am7 D7 | Gmaj7', repeats: 1, fill: true, grid: jamGrooves.rock.drums },
    ], harmony: 'strum', bass: 'fifth', leading: 'compact', position: 'any', voicings: {},
  } satisfies ArrangementInput;
}

export function arrangementGridSteps(meter: RhythmMeter) {
  return rhythmMeters[meter].length / 3;
}

const splitChords = /[\s,;]+(?![^()]*\))/u;
const barPattern = /[|\r\n]+(?![^()]*\))/u;
const durationPattern = /^(.*?)(?::(\d+(?:\.\d+)?))?$/u;

export function parseArrangementBars(body: string, meter: RhythmMeter): InputChord[][] | undefined {
  const capacity = rhythmMeters[meter].length;
  const bars = body.split(barPattern).map((bar) => bar.trim()).filter(Boolean);
  if (!bars.length) return;
  const ready: InputChord[][] = [];
  for (const bar of bars) {
    const items = bar.split(splitChords).filter(Boolean).map((token) => {
      const [, symbol, duration] = durationPattern.exec(token)!;
      const rest = /^N\.?C\.?$/iu.test(symbol);
      const chord = rest ? undefined : parseChordSymbol(symbol) ?? undefined;
      const ticks = duration === undefined ? undefined : Number(duration) * 12;
      return { symbol: chord?.name ?? symbol, ticks, chord, valid: (rest || !!chord) && (ticks === undefined || Number.isInteger(ticks) && ticks > 0) };
    });
    if (!items.length || items.some(({ valid }) => !valid)) return;
    const specified = items.reduce((total, { ticks }) => total + (ticks ?? 0), 0);
    const blanks = items.filter(({ ticks }) => ticks === undefined).length;
    const left = capacity - specified;
    if (left < blanks || left < 0) return;
    let taken = 0;
    ready.push(items.map(({ symbol, chord, ticks }) => ({
      symbol, chord, ticks: ticks ?? (Math.floor((++taken) * left / blanks) - Math.floor((taken - 1) * left / blanks)),
    })));
  }
  return ready;
}

export function transposeArrangementText(body: string, source: Key, shift: number) {
  const target = shiftKey(source, shift);
  return {
    target,
    body: body.split(/([\s|,;]+(?![^()]*\)))/u).map((token) => {
      if (/^[\s|,;]*$/u.test(token)) return token;
      const [, symbol, duration] = durationPattern.exec(token)!;
      const chord = parseChordSymbol(symbol);
      if (!chord) return token;
      const transposed = transposeProgression([{ text: symbol, kind: 'chord', chord }], source, target)[0].text;
      return transposed + (duration === undefined ? '' : ':' + duration);
    }).join(''),
  };
}

function voices(chord: ChordDefinition, position: ArrangementPosition) {
  return findChordVoicings(chord, { fretCount: instruments.acoustic.defaultFretCount,
    position, maxSpan: 5, allowBarre: true, completeOnly: false }).slice(0, 16);
}

function compareVoicing(previous: Voicing, current: Voicing) {
  const old = new Set(previous.pitches.flatMap((pitch) => pitch ? [semitoneIndex(pitch)] : []));
  let same = 0;
  let travel = 0;
  for (const [index, pitch] of current.pitches.entries()) {
    if (pitch && old.has(semitoneIndex(pitch))) same++;
    const prior = fretAt(index, previous);
    const active = fretAt(index, current);
    travel += prior !== undefined && active !== undefined ? Math.abs(active - prior) : prior === active ? 0 : 2;
  }
  return travel - 5 * same;
}

function fretAt(index: number, voicing: Voicing) {
  return voicing.shape.strings[index]?.fret;
}

function pianoVoicing(chord: ChordDefinition) {
  const low = (tone: SpelledPitch, minimum: number) => {
    let target = semitoneIndex(tone);
    while (target - 12 >= minimum) target -= 12;
    return target;
  };
  return [low(chord.bass ?? chord.root, 48), ...chord.tones.map(({ pitch }) => low(pitch, 60))];
}

export type ArrangementTimeline = ReturnType<typeof buildArrangement>;

export function buildArrangement(input: ArrangementInput) {
  const meter = rhythmMeters[input.meter];
  const steps = arrangementGridSteps(input.meter);
  const invalid: number[] = [];
  const bars: ArrangementBar[] = [];
  input.sections.forEach((section, index) => {
    const parsed = parseArrangementBars(section.body, input.meter);
    if (!parsed) { invalid.push(index); return; }
    for (let loop = 0; loop < section.repeats; loop++) for (const [bar, chords] of parsed.entries()) {
      bars.push({ name: section.name, chords, section: index, number: bars.length + 1, grid: section.grid, fill: section.fill && bar === parsed.length - 1 });
    }
  });
  const length = Math.max(bars.length * meter.length, Math.ceil((input.midi?.length ?? 0) / meter.length) * meter.length);
  const events: ArrangementEvent[] = [];
  const candidates = new Map<string, { compact?: Voicing; connected?: Voicing; active?: Voicing; options: Voicing[] }>();
  const voicingLists = new Map<string, Voicing[]>();
  const line = bars.flatMap((bar) => bar.chords.filter(({ chord }) => !!chord));
  let previous: Voicing | undefined;
  let harmonyIndex = 0;
  const missing = new Set<string>();

  bars.forEach((bar, index) => {
    const start = index * meter.length;
    for (const drum of arrangementDrums) {
      const pulse = new Set(bar.grid[drum]);
      if (bar.fill && drum === 'snare') [steps - 3, steps - 2, steps - 1].forEach((step) => pulse.add(step));
      for (const step of pulse) if (step < steps && step >= 0) {
        events.push({ track: 'drums', at: start + step * 3, length: 2.5, midi: midiDrums[drum], velocity: drum === 'hat' ? .51 : .78, sound: drum });
      }
    }
    let chordAt = start;
    for (const { chord, ticks, symbol } of bar.chords) {
      const at = chordAt;
      chordAt += ticks;
      if (!chord) continue;
      const following = line[(harmonyIndex + 1) % line.length]?.symbol ?? symbol;
      harmonyIndex++;
      const bass = jamBassNotes(symbol, following, input.bass);
      for (let offset = 0; offset < ticks; offset += meter.beat) {
        const pitch = bass[Math.floor(offset / meter.beat) % bass.length];
        events.push({ track: 'bass', at: at + offset, length: Math.min(meter.beat, ticks - offset) * .82, midi: semitoneIndex(pitch), velocity: .73, sound: 'bass' });
      }
      let options = voicingLists.get(symbol);
      if (!options) { options = voices(chord, input.position); voicingLists.set(symbol, options); }
      const compact = options[0];
      const last = previous;
      const connected = last && options.length ? [...options].sort((a, b) => compareVoicing(last, a) - compareVoicing(last, b))[0] : compact;
      const active = options.find((option) => option.key === input.voicings[symbol]) ?? (input.leading === 'connected' ? connected : compact);
      if (!candidates.has(symbol)) candidates.set(symbol, { compact, connected, active, options });
      const pitches = input.harmony === 'piano' ? pianoVoicing(chord) : active?.pitches.flatMap((pitch) => pitch ? [semitoneIndex(pitch)] : []) ?? [];
      if (active) previous = active;
      if (!pitches.length) { missing.add(symbol); continue; }
      if (input.harmony === 'arp') {
        const interval = Math.min(6, ticks / Math.max(1, pitches.length));
        for (let step = 0; step < Math.round(ticks / interval); step++) {
          const when = step * interval;
          if (when < ticks) events.push({ track: 'harmony', at: at + when, length: Math.min(8, ticks - when), midi: pitches[step % pitches.length], velocity: .62, sound: 'guitar' });
        }
      } else for (const [voice, midi] of pitches.entries()) {
        const offset = input.harmony === 'piano' ? 0 : voice * .22;
        events.push({ track: 'harmony', at: at + offset, length: Math.max(.1, ticks - offset) * .86, velocity: .59, midi, sound: input.harmony === 'piano' ? 'piano' : 'guitar' });
      }
    }
  });

  events.push(...input.midi?.events ?? []);
  return { invalid, length, meter, bars, events: events.sort((a, b) => a.at - b.at), candidates, missing: [...missing] };
}

export function arrangementPitch(event: ArrangementEvent) {
  return pitchFromMidi(event.midi);
}
