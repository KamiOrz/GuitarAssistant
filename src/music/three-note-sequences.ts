import { fretboardNotes, instruments } from './fretboard.ts';
import { standardTuning } from './guitar.ts';
import { formatPitch } from './pitch.ts';

export const sequenceShapes = {
  Sol: { first: 1, last: 5, octave: 3 },
  La: { first: 4, last: 8, octave: 3 },
  Si: { first: 7, last: 10, octave: 3 },
  Re: { first: 9, last: 13, octave: 4 },
  Mi: { first: 12, last: 15, octave: 4 },
} as const;

export type SequenceShape = keyof typeof sequenceShapes;
export const sequenceOrders = ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'] as const;
export type SequenceOrder = (typeof sequenceOrders)[number];
export const defaultMix: readonly SequenceOrder[] = ['ACB', 'CBA'];

export const sequenceFretCount = instruments.acoustic.defaultFretCount;
export const sequenceFretboard = fretboardNotes(standardTuning, sequenceFretCount, 0);

export function sequenceNotes(shape: SequenceShape) {
  const { first, last, octave } = sequenceShapes[shape];
  const window = sequenceFretboard.filter(({ fret }) => fret >= first && fret <= last);
  return ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'D'].map((letter, index) => {
    const high = index >= 7;
    const name = letter + (octave + Number(high));
    const position = window.find(({ pitch }) => formatPitch(pitch) === name);
    if (!position) throw new Error(`${shape} has no ${name} in its fret range.`);
    return { ...position, degree: index % 7 + 1, high };
  });
}

export function sequenceGroups(shape: SequenceShape, orders: readonly SequenceOrder[]) {
  const notes = sequenceNotes(shape);
  return Array.from({ length: 7 }, (_, group) => {
    const order = orders[group % orders.length];
    return {
      order,
      notes: [...order].map((letter) => notes[group + 'ABC'.indexOf(letter)]),
    };
  });
}

export type SequenceNote = ReturnType<typeof sequenceNotes>[number];
export type SequenceGroup = ReturnType<typeof sequenceGroups>[number];
export type SequenceRange = { first: number; last: number; loop: boolean };
export type SequenceCursor = { group: number; note: number; beat: number; step: number };
export type SequenceTick = SequenceCursor & { at: number; beatDuration: number };
export type SequenceSubdivision = 2 | 3;

export function nextSequenceTick(tick: SequenceTick, subdivision: SequenceSubdivision, bpm: number, range: SequenceRange): SequenceTick {
  const step = tick.beat < 0 ? 0 : (tick.step + 1) % subdivision;
  const beat = step === 0 ? tick.beat + 1 : tick.beat;
  const at = tick.at + tick.beatDuration / (tick.beat < 0 ? 1 : subdivision);
  const beatDuration = step === 0 ? 60 / bpm : tick.beatDuration;

  if (tick.beat < 0) return { ...tick, at, beat, step, beatDuration };
  const note = (tick.note + 1) % 3;
  let group = tick.group + Number(note === 0);
  if (group > range.last && range.loop) group = range.first;
  return { group, note, beat, step, at, beatDuration };
}
