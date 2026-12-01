import { keyChords, type KeySignature } from './key-signatures.ts';
import { convertProgression } from './capo.ts';
import { parseChordSymbol } from './chord-symbol.ts';
import { noteName } from './pitch.ts';

export const practicePresets = ['change', 'pop', 'jazz', 'blues'] as const;
export type PracticePreset = (typeof practicePresets)[number];
export type PracticeSlot = { symbol: string; beats: number };
export type PracticeRange = { first: number; last: number };
export type PracticeSettings = {
  meter: number;
  countIn: number;
  range: PracticeRange;
  startBpm: number;
  capBpm: number;
  increment: number;
};

export function practicePreset(name: PracticePreset, key: KeySignature): PracticeSlot[] {
  const chords = keyChords(key, 'major', false);
  const layout = name === 'change' ? [0, 4] : name === 'pop' ? [0, 4, 5, 3] : name === 'jazz' ? [1, 4, 0, 0]
    : [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4];
  return layout.map((degree) => ({
    symbol: chords[degree].symbol + (name === 'blues' ? '7' : name === 'jazz' && degree === 1 ? '7' : name === 'jazz' && degree === 4 ? '7' : ''),
    beats: 4,
  }));
}

export function transposePractice(slots: readonly PracticeSlot[], from: KeySignature, to: KeySignature) {
  return slots.map((slot) => {
    const parsed = parseChordSymbol(slot.symbol);
    if (!parsed) return slot;
    const root = noteName(parsed.root);
    const bass = parsed.bass ? noteName(parsed.bass) : undefined;
    const suffix = parsed.name.slice(root.length, bass ? -(bass.length + 1) : undefined);
    const [converted] = convertProgression([{ text: parsed.name, chord: { root, bass, suffix } }],
      { tonic: from.major, mode: 'major' }, { tonic: to.major, mode: 'major' });
    return { ...slot, symbol: converted.text };
  });
}

export function practiceTimeline(slots: readonly PracticeSlot[], meter: number) {
  const indexes = slots.flatMap((slot, index) => Array<number>(slot.beats).fill(index));
  return { indexes, bars: Math.ceil(indexes.length / meter) };
}

export function practiceFrame(timeline: ReturnType<typeof practiceTimeline>, settings: PracticeSettings, tick: number) {
  const { indexes, bars } = timeline;
  const firstBar = Math.max(1, Math.min(bars, settings.range.first));
  const lastBar = Math.max(firstBar, Math.min(bars, settings.range.last));
  const start = (firstBar - 1) * settings.meter;
  const end = Math.min(indexes.length, lastBar * settings.meter);
  const length = Math.max(1, end - start);
  const elapsed = tick - settings.countIn;
  const round = Math.max(0, Math.floor(elapsed / length));
  const offset = Math.max(0, elapsed) % length;
  const index = start + offset;
  const nextIndex = indexes.findIndex((slot, i) => i > index && i < end && slot !== indexes[index]);
  return {
    count: elapsed < 0 ? tick + 1 : null,
    round: round + 1,
    bpm: Math.min(Math.max(settings.startBpm, settings.capBpm), settings.startBpm + round * settings.increment),
    slot: indexes[index],
    next: indexes[nextIndex >= 0 ? nextIndex : start],
    bar: Math.floor(index / settings.meter) + 1,
    beat: index % settings.meter,
    atDownbeat: elapsed < 0 ? tick === 0 : index % settings.meter === 0,
  };
}
