import { pitchFromMidi } from './note-reference.ts';
import { formatPitch, pitchClass, samePitch, sameSpelling, semitoneIndex, type Accidental, type SpelledPitch } from './pitch.ts';
import { createScale, type Scale, type ScaleType } from './scales.ts';

export const scaleDrillFamilies = {
  pentatonic: ['minorPentatonic', 'blues', 'majorPentatonic'],
  majorMinor: ['major', 'minor', 'harmonic', 'melodic'],
  modes: ['dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian'],
} as const satisfies Record<string, readonly ScaleType[]>;
export type ScaleDrillFamily = keyof typeof scaleDrillFamilies;
export type ScaleDrillMode = 'hear' | 'complete' | 'order';
const tonics = ['A', 'A', 'C', 'G', 'D', 'E♭', 'E', 'F'];
const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

export function scaleDrillQuestion(index: number, family: ScaleDrillFamily, mode: ScaleDrillMode) {
  const options = scaleDrillFamilies[family];
  const starter = family === 'pentatonic' && mode !== 'hear' ? 1 : 0;
  const type = options[(index + starter) % options.length];
  const scale = createScale(tonics[index % tonics.length], type);
  const notes = scale.tones.map(({ pitch }) => ({ ...pitch, octave: pitch.octave - 1 }));
  const missing = type === 'blues' ? scale.tones.findIndex(({ degree }) => degree === 'b5') : (index % (notes.length - 1)) + 1;
  const tonic = { ...scale.root, octave: scale.root.octave - 1 };
  return { scale, tonic, notes, missing };
}

export function scaleDrillNotes(scale: Scale, rootOctave: number) {
  const shift = rootOctave - scale.root.octave;
  return [...scale.tones.map(({ pitch }) => ({ ...pitch, octave: pitch.octave + shift })), { ...scale.root, octave: rootOctave + 1 }];
}

export function scaleMissingChoices(correct: SpelledPitch) {
  const midi = semitoneIndex(correct);
  const alternatives = letters.flatMap((letter) => [-1, 0, 1].flatMap((accidental) =>
    [-1, 0, 1].map((octave) => ({ letter, accidental: accidental as Accidental, octave: correct.octave + octave }))));
  const enharmonic = alternatives.find((tone) => samePitch(tone, correct) && !sameSpelling(tone, correct));
  const tones = [pitchFromMidi(midi - 1), correct, ...(enharmonic ? [enharmonic] : [pitchFromMidi(midi + 2)]), pitchFromMidi(midi + 1)];
  return tones.sort((a, b) => semitoneIndex(a) - semitoneIndex(b) || formatPitch(a).localeCompare(formatPitch(b)));
}

export function scaleOrderChoices(notes: readonly SpelledPitch[]) {
  const shuffled = notes.slice(1).filter((_, index) => index % 2 === 1).reverse();
  return [...shuffled, ...notes.slice(1).filter((_, index) => index % 2 === 0)];
}

export function compareScaleTypes(root: string, target: ScaleType, answer: ScaleType) {
  const wanted = createScale(root, target);
  const heard = createScale(root, answer);
  const difference = (a: Scale, b: Scale) => a.tones.filter((tone) => !b.tones.some((other) => pitchClass(other.pitch) === pitchClass(tone.pitch)));
  return { missing: difference(wanted, heard), extra: difference(heard, wanted) };
}

export function gradeScaleMissing(correct: SpelledPitch, selected: SpelledPitch) {
  return { sound: samePitch(correct, selected), spelling: sameSpelling(correct, selected) };
}

export function scaleOrderMatches(expected: readonly SpelledPitch[], selected: readonly SpelledPitch[]) {
  return expected.map((pitch, index) => !!selected[index] && sameSpelling(pitch, selected[index]));
}

