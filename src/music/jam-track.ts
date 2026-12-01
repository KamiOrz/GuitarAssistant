import { practicePreset, transposePractice } from './chord-practice.ts';
import { parseChordSymbol } from './chord-symbol.ts';
import { keyAt, keyChords, wheel } from './key-signatures.ts';
import { pitchClass, semitoneIndex, spellDegree } from './pitch.ts';
import { scaleIds, type ScaleType } from './scales.ts';

export const jamStyles = ['pop', 'rock', 'blues', 'jazz'] as const;
export const jamProgressions = ['pop', 'minor', 'blues', 'jazz'] as const;
export type JamStyle = (typeof jamStyles)[number];
export type JamProgression = (typeof jamProgressions)[number];
export type Drum = 'kick' | 'snare' | 'hat';
export type DrumGrid = Record<Drum, readonly number[]>;
export type JamSelection = { key: number; style: JamStyle; progression: JamProgression; scale: ScaleType };
export type JamLocks = Partial<Record<keyof JamSelection, boolean>>;
export type JamGuitar = 'strum' | 'arp';
export type JamBass = 'root' | 'fifth' | 'walk';

export const jamGrooves: Record<JamStyle, { drums: DrumGrid; guitar: readonly number[]; bass: readonly number[]; swing: boolean }> = {
  pop: { drums: { kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }, guitar: [0, 4, 8, 12], bass: [0, 8], swing: false },
  rock: { drums: { kick: [0, 7, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }, guitar: [0, 2, 6, 8, 10, 14], bass: [0, 4, 8, 12], swing: false },
  blues: { drums: { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }, guitar: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 4, 8, 12], swing: true },
  jazz: { drums: { kick: [0, 8], snare: [6, 14], hat: [0, 4, 6, 8, 12, 14] }, guitar: [0, 2, 8, 14], bass: [0, 4, 8, 12], swing: true },
};

export function randomJam(current: JamSelection, locks: JamLocks, random = Math.random): JamSelection {
  const pick = <T,>(items: readonly T[], previous: T) => {
    const others = items.filter((item) => item !== previous);
    return others[Math.floor(random() * others.length)] ?? previous;
  };
  return {
    key: locks.key ? current.key : pick(wheel.map(([key]) => key.fifths), current.key),
    style: locks.style ? current.style : pick(jamStyles, current.style),
    progression: locks.progression ? current.progression : pick(locks.key
      ? jamProgressions.filter((entry) => (entry === 'minor') === (current.progression === 'minor'))
      : jamProgressions, current.progression),
    scale: locks.scale ? current.scale : pick(scaleIds, current.scale),
  };
}

export function jamKey(key: number, bar: number, every: number) {
  const shift = every ? Math.floor(bar / every) % 12 : 0;
  if (!shift) return keyAt(key);
  const sector = (key + 12 + shift) % 12;
  return wheel[sector][0];
}

export function jamChords(mode: JamProgression, key: number, relativeTo: number, custom: readonly string[]) {
  const selected = keyAt(key);
  if (custom.length) return transposePractice(custom.map((symbol) => ({ symbol, beats: 4 })), keyAt(relativeTo), selected).map(({ symbol }) => symbol);
  if (mode === 'minor') {
    const chords = keyChords(selected, 'minor', false);
    return [0, 5, 2, 6].map((degree) => chords[degree].symbol);
  }
  return practicePreset(mode, selected).map(({ symbol }) => symbol);
}

export function jamOffset(step: number, swing: boolean) {
  return swing && step % 4 === 2 ? Math.floor(step / 4) + 2 / 3 : step / 4;
}

export function jamBassNotes(symbol: string, next: string, style: JamBass) {
  const chord = parseChordSymbol(symbol)!;
  const after = parseChordSymbol(next)!;
  const lowest = (pitch: typeof chord.root) => {
    const pc = pitchClass(pitch);
    const target = pc >= 4 ? 24 + pc : 36 + pc;
    return { ...pitch, octave: pitch.octave + (target - semitoneIndex(pitch)) / 12 };
  };
  const root = lowest(chord.bass ?? chord.root);
  const third = lowest(chord.tones[1]?.pitch ?? chord.root);
  const fifth = lowest(chord.tones[2]?.pitch ?? chord.root);
  if (style === 'root') return [root];
  if (style === 'fifth') return [root, fifth];
  const approach = lowest(spellDegree(after.bass ?? after.root, 'b7'));
  return [root, third, fifth, approach];
}

export type JamHarmony = Pick<JamSelection, 'key' | 'progression'> & { every: number; custom: readonly string[] };

export function jamFrame(plan: JamHarmony, bar: number) {
  const key = jamKey(plan.key, bar, plan.every);
  const harmony = jamChords(plan.progression, key.fifths, plan.key, plan.custom);
  const index = (plan.every ? bar % plan.every : bar) % harmony.length;
  return { key, symbol: harmony[index], index };
}

export function parseJamChords(text: string) {
  const tokens = text.trim().split(/[\s|,;]+(?![^()]*\))/u).filter(Boolean);
  const chords = tokens.map(parseChordSymbol);
  return tokens.length <= 16 && chords.every((chord) => chord !== null) ? chords.map((chord) => chord!.name) : null;
}
