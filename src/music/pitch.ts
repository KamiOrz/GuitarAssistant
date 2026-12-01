export type NoteLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
export type Accidental = -2 | -1 | 0 | 1 | 2;

export interface SpelledPitch {
  readonly letter: NoteLetter;
  readonly accidental: Accidental;
  readonly octave: number;
}

const naturalSemitones: Record<NoteLetter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const accidentalOffsets: Record<string, Accidental> = {
  '': 0, '♮': 0,
  '#': 1, '♯': 1,
  '##': 2, '♯♯': 2, '𝄪': 2, x: 2, X: 2,
  b: -1, '♭': -1,
  bb: -2, '♭♭': -2, '𝄫': -2,
};
const accidentalSymbols: Record<Accidental, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };
const pitchPattern = /^([A-Ga-g])(##|♯♯|bb|♭♭|[#♯b♭♮xX𝄪𝄫])?([+−-]?\d+)$/u;

export function parsePitch(text: string): SpelledPitch | null {
  const match = pitchPattern.exec(text.trim());
  if (!match) return null;

  const [, letter, accidental = '', octaveText] = match;
  const octave = Number(octaveText.replace('−', '-'));
  if (!Number.isSafeInteger(octave)) return null;

  const pitch: SpelledPitch = {
    letter: letter.toUpperCase() as NoteLetter,
    accidental: accidentalOffsets[accidental],
    octave: octave === 0 ? 0 : octave,
  };
  const frequency = pitchFrequency(pitch);
  return Number.isFinite(frequency) && frequency > 0 ? pitch : null;
}

export function formatPitch(pitch: SpelledPitch): string {
  return `${pitch.letter}${accidentalSymbols[pitch.accidental]}${pitch.octave}`;
}

/** C−1 is 0. Accidentals may cross the octave boundary of the written note. */
export function semitoneIndex(pitch: SpelledPitch): number {
  return (pitch.octave + 1) * 12 + naturalSemitones[pitch.letter] + pitch.accidental;
}

export function pitchClass(pitch: SpelledPitch): number {
  return ((semitoneIndex(pitch) % 12) + 12) % 12;
}

export function pitchFrequency(pitch: SpelledPitch): number {
  return 440 * 2 ** ((semitoneIndex(pitch) - 69) / 12);
}

export function samePitch(first: SpelledPitch, second: SpelledPitch): boolean {
  return semitoneIndex(first) === semitoneIndex(second);
}

export function sameSpelling(first: SpelledPitch, second: SpelledPitch): boolean {
  return first.letter === second.letter && first.accidental === second.accidental && first.octave === second.octave;
}

export function guitarWrittenPitch(sounding: SpelledPitch): SpelledPitch {
  return { ...sounding, octave: sounding.octave + 1 };
}

export function guitarSoundingPitch(written: SpelledPitch): SpelledPitch {
  return { ...written, octave: written.octave - 1 };
}

const degrees = [0, 2, 4, 5, 7, 9, 11];
const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const chromaticSpellings = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function noteName(pitch: SpelledPitch) { return formatPitch(pitch).replace(/-?\d+$/, ''); }

export function degreeNumber(degree: string) { return Number(degree.replace(/^[b#]+/, '')); }

export function spellDegree(root: SpelledPitch, degree: string) {
  const offset = degreeNumber(degree) - 1;
  const letterIndex = letters.indexOf(root.letter) + offset;
  const letter = letters[letterIndex % 7];
  const octave = root.octave + Math.floor(letterIndex / 7);
  const alteration = (degree.match(/#/g)?.length ?? 0) - (degree.match(/b/g)?.length ?? 0);
  const index = semitoneIndex(root) + degrees[offset % 7] + 12 * Math.floor(offset / 7) + alteration;
  const accidental = index - semitoneIndex({ letter, octave, accidental: 0 });
  return Math.abs(accidental) <= 2 ? { letter, octave, accidental: accidental as Accidental }
    : parsePitch(`${chromaticSpellings[((index % 12) + 12) % 12]}${Math.floor(index / 12) - 1}`)!;
}
