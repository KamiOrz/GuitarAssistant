import { chordRoots, parseChordSymbol, spellChordPitch, type ChordDefinition } from './chord-symbol.ts';
import { findChordVoicings } from './chord-voicings.ts';
import { instruments } from './fretboard.ts';
import { noteName, parsePitch, pitchClass, semitoneIndex, type SpelledPitch } from './pitch.ts';

export const drillQualities = ['', 'm', 'dim', 'aug', '7', 'maj7', 'm7'] as const;
export type DrillQuality = typeof drillQualities[number];
export type ChordDrillLevel = 'triads' | 'sevenths';
export type ChordDrillMode = 'read' | 'build' | 'hear';
export type ChordAnswer = { root: string; quality: DrillQuality; inversion: number };
type ChordExercise = readonly [typeof chordRoots[number], DrillQuality, number];

const triads: readonly ChordExercise[] = [
  ['C', '', 1], ['A', 'm', 0], ['D', 'm', 2], ['G', '', 0], ['B', 'dim', 1], ['F', 'aug', 0],
  ['E♭', '', 2], ['E', 'm', 1], ['F♯', 'dim', 0], ['B♭', 'm', 2],
];
const sevenths: readonly ChordExercise[] = [
  ['G', '7', 2], ['C', 'maj7', 1], ['D', 'm7', 3], ['A', '7', 0], ['F', 'maj7', 2], ['E', 'm7', 0],
];

export const drillFretCount = instruments.acoustic.defaultFretCount;
const filters = { fretCount: 12, position: 'any', maxSpan: 5, allowBarre: true, completeOnly: true } as const;

export function chordAnswerSymbol({ root, quality, inversion }: ChordAnswer) {
  const chord = parseChordSymbol(root + quality);
  if (!chord || !chord.tones[inversion]) return undefined;
  const bass = chord.tones[inversion].pitch;
  return chord.name + (inversion ? '/' + noteName(bass) : '');
}

export function drillChordVoicing(answer: ChordAnswer) {
  const symbol = chordAnswerSymbol(answer);
  if (!symbol) return undefined;
  const chord = parseChordSymbol(symbol)!;
  const voicing = findChordVoicings(chord, { ...filters, bass: chord.bass ?? chord.root })[0];
  if (!voicing) return undefined;
  const pitches = voicing.pitches.flatMap((pitch) => pitch ? [spellChordPitch(chord, pitch)] : [])
    .sort((a, b) => semitoneIndex(a) - semitoneIndex(b));
  return { chord, voicing, pitches, answer };
}

export function chordDrillQuestion(index: number, level: ChordDrillLevel, mode: ChordDrillMode) {
  const all = level === 'triads' ? triads : [...triads.slice(0, 1), ...sevenths, ...triads.slice(1)];
  const pool = mode === 'hear' ? all.filter(([, quality]) => quality !== 'aug') : all;
  for (let offset = 0; offset < pool.length; offset++) {
    const [root, quality, inversion] = pool[(index + offset) % pool.length];
    const result = drillChordVoicing({ root, quality, inversion });
    if (result) return result;
  }
  throw new Error('The chord question pool has no playable voicings.');
}

export function checkChordAnswer(target: ChordAnswer, answer: ChordAnswer) {
  const actual = parsePitch(answer.root + '4');
  const expected = parsePitch(target.root + '4');
  const root = !!actual && !!expected && pitchClass(actual) === pitchClass(expected);
  const quality = target.quality === answer.quality;
  const inversion = target.inversion === answer.inversion;
  return { root, quality, inversion, correct: root && quality && inversion };
}

export function checkChordFingering(chord: ChordDefinition, pitches: readonly SpelledPitch[]) {
  const sorted = [...pitches].sort((a, b) => semitoneIndex(a) - semitoneIndex(b));
  const lowest = sorted[0];
  const expectedBass = chord.bass ?? chord.root;
  const real = new Map(sorted.map((pitch) => [pitchClass(pitch), pitch]));
  const expected = new Set(chord.tones.map(({ pitch }) => pitchClass(pitch)));
  const missing = chord.tones.filter(({ pitch }) => !real.has(pitchClass(pitch))).map(({ pitch }) => noteName(pitch));
  const extra = [...real].flatMap(([pitchIndex, pitch]) => expected.has(pitchIndex) ? [] : [noteName(pitch)]);
  const bass = !!lowest && pitchClass(lowest) === pitchClass(expectedBass);
  return { missing, extra, lowest, bass, correct: bass && missing.length === 0 && extra.length === 0 };
}

export function arrangeChordAudio(pitches: readonly SpelledPitch[], arpeggio: boolean) {
  return pitches.map((pitch, index) => ({ pitch, delay: arpeggio ? index * 185 : 0 }));
}
