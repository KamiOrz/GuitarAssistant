import { createScale } from './scales.ts';
import { noteName, parsePitch, pitchClass, semitoneIndex, type SpelledPitch } from './pitch.ts';

export type KeyMode = 'major' | 'minor' | 'harmonic';
export type Clef = 'treble' | 'bass' | 'alto' | 'tenor';

export const keys = [
  ['C♭', 'A♭', -7], ['G♭', 'E♭', -6], ['D♭', 'B♭', -5], ['A♭', 'F', -4],
  ['E♭', 'C', -3], ['B♭', 'G', -2], ['F', 'D', -1], ['C', 'A', 0],
  ['G', 'E', 1], ['D', 'B', 2], ['A', 'F♯', 3], ['E', 'C♯', 4],
  ['B', 'G♯', 5], ['F♯', 'D♯', 6], ['C♯', 'A♯', 7],
].map(([major, minor, fifths]) => ({ major: String(major), minor: String(minor), fifths: Number(fifths) }));
export type KeySignature = (typeof keys)[number];

const mod = (value: number, size: number) => ((value % size) + size) % size;
export const wheel = Array.from({ length: 12 }, (_, sector) => keys
  .filter(({ fifths }) => mod(fifths, 12) === sector)
  .sort((a, b) => Math.abs(a.fifths) - Math.abs(b.fifths) || b.fifths - a.fifths));

export const keyAt = (fifths: number) => keys.find((key) => key.fifths === fifths) ?? keys[7];
export const tonicName = (key: KeySignature, mode: KeyMode) => mode === 'major' ? key.major : key.minor;
export const keyScale = (key: KeySignature, mode: KeyMode) => createScale(tonicName(key, mode), mode);
export const relativeMode = (mode: KeyMode): KeyMode => mode === 'major' ? 'minor' : 'major';

export function parallelKey(key: KeySignature, mode: KeyMode) {
  const source = tonicName(key, mode);
  const parallel = relativeMode(mode);
  const pc = pitchClass(parsePitch(source + '4')!);
  const target = keys.find((candidate) => tonicName(candidate, parallel) === source)
    ?? wheel.flat().filter((candidate) => pitchClass(parsePitch(tonicName(candidate, parallel) + '4')!) === pc)
      .sort((a, b) => Math.abs(a.fifths) - Math.abs(b.fifths))[0];
  return { key: target, mode: parallel };
}

const clefSteps: Record<Clef, [number[], number[]]> = {
  // Staff steps start at the top line. Odd numbers are spaces.
  treble: [[0, 3, -1, 2, 5, 1, 4], [4, 1, 5, 2, 6, 3, 7]],
  bass: [[2, 5, 1, 4, 7, 3, 6], [6, 3, 7, 4, 8, 5, 9]],
  alto: [[1, 4, 0, 3, 6, 2, 5], [5, 2, 6, 3, 7, 4, 8]],
  tenor: [[6, 2, 5, 1, 4, 0, 3], [3, 7, 4, 8, 5, 9, 6]],
};

export function signatureMarks(key: KeySignature, clef: Clef) {
  const sharp = key.fifths > 0;
  const notes = sharp ? 'FCGDAEB' : 'BEADGCF';
  const sign = sharp ? '♯' : '♭';
  return [...notes].slice(0, Math.abs(key.fifths)).map((letter, index) => ({
    name: letter + sign,
    sign,
    step: clefSteps[clef][sharp ? 0 : 1][index],
  }));
}

const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const triads: Record<string, [string, string]> = {
  '4,7': ['', ''], '3,7': ['m', ''], '3,6': ['dim', '°'], '4,8': ['aug', '+'],
};
const sevenths: Record<string, [string, string]> = {
  '4,7,11': ['maj7', 'maj7'], '4,7,10': ['7', '7'], '3,7,10': ['m7', '7'],
  '3,6,10': ['m7b5', 'ø7'], '3,6,9': ['dim7', '°7'], '3,7,11': ['mMaj7', 'maj7'],
  '4,8,11': ['augMaj7', '+maj7'],
};

export type KeyChord = { degree: number; symbol: string; roman: string; pitches: SpelledPitch[] };

export function keyChords(key: KeySignature, mode: KeyMode, seventh: boolean): KeyChord[] {
  const notes = keyScale(key, mode).tones.map(({ pitch }) => pitch);
  return notes.map((root, degree) => {
    const pitches = Array.from({ length: seventh ? 4 : 3 }, (_, stack) => {
      const index = degree + 2 * stack;
      const pitch = notes[index % 7];
      return { ...pitch, octave: pitch.octave + Math.floor(index / 7) };
    });
    const intervals = pitches.slice(1).map((pitch) => semitoneIndex(pitch) - semitoneIndex(root));
    const [suffix, mark] = (seventh ? sevenths : triads)[intervals.join(',')];
    const roman = intervals[0] === 3 ? numerals[degree].toLowerCase() : numerals[degree];
    return { degree, symbol: noteName(root) + suffix, roman: roman + mark, pitches };
  });
}

export const progressions = {
  pop: { modes: ['major'], degrees: [0, 4, 5, 3] },
  minor: { modes: ['minor'], degrees: [0, 5, 2, 6] },
  harmonic: { modes: ['harmonic'], degrees: [0, 3, 4, 0] },
  jazz: { modes: ['major', 'minor', 'harmonic'], degrees: [1, 4, 0] },
  authentic: { modes: ['major', 'minor', 'harmonic'], degrees: [4, 0] },
  plagal: { modes: ['major', 'minor', 'harmonic'], degrees: [3, 0] },
  deceptive: { modes: ['major', 'minor', 'harmonic'], degrees: [4, 5] },
} as const;

export function nearbyKeys(key: KeySignature) {
  return [-1, 1].map((offset) => {
    const fifths = key.fifths + offset;
    return keys.find((candidate) => candidate.fifths === fifths) ?? wheel[mod(fifths, 12)][0];
  });
}

export function keyComparison(first: KeySignature, firstMode: KeyMode, second: KeySignature, secondMode: KeyMode) {
  const a = keyScale(first, firstMode).tones.map(({ pitch }) => pitch);
  const b = keyScale(second, secondMode).tones.map(({ pitch }) => pitch);
  const pairs = a.flatMap((pitch) => b.filter((other) => pitchClass(other) === pitchClass(pitch)).map((other) => ({ pitch, other })));
  return {
    pairs,
    firstOnly: a.filter((pitch) => !pairs.some((pair) => pair.pitch === pitch)),
    secondOnly: b.filter((pitch) => !pairs.some((pair) => pair.other === pitch)),
  };
}
