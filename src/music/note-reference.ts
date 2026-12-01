import { guitarSoundingPitch, guitarWrittenPitch, parsePitch, semitoneIndex, spellDegree, type Accidental, type SpelledPitch } from './pitch.ts';

export const referenceClefs = ['guitar', 'treble', 'bass', 'alto', 'tenor'] as const;
export type ReferenceClef = (typeof referenceClefs)[number];
const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const spelling = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const floorMod = (value: number, base: number) => ((value % base) + base) % base;
const low = { guitar: 'E4', treble: 'E4', bass: 'G2', alto: 'F3', tenor: 'D3' };
export const solfege = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti'];

export function pitchFromMidi(note: number) {
  return parsePitch(spelling[floorMod(note, 12)] + (Math.floor(note / 12) - 1))!;
}

export function noteOnMessage(bytes: ArrayLike<number>) {
  if (bytes.length < 3 || (bytes[0] & 0xf0) !== 0x90 || bytes[2] <= 0 || bytes[1] > 127) return;
  return { number: bytes[1], velocity: bytes[2], channel: bytes[0] & 0x0f };
}

export function noteOffMessage(bytes: ArrayLike<number>) {
  if (bytes.length < 3 || bytes[1] > 127) return;
  const status = bytes[0] & 0xf0;
  return status === 0x80 || (status === 0x90 && bytes[2] === 0)
    ? { number: bytes[1], channel: bytes[0] & 0x0f } : undefined;
}

const diatonic = (pitch: SpelledPitch) => pitch.octave * 7 + letters.indexOf(pitch.letter);
export const staffWritten = (sounding: SpelledPitch, clef: ReferenceClef) => clef === 'guitar' ? guitarWrittenPitch(sounding) : sounding;

export function staffStep(sounding: SpelledPitch, clef: ReferenceClef) {
  return diatonic(staffWritten(sounding, clef)) - diatonic(parsePitch(low[clef])!);
}

export function pitchFromStaff(step: number, clef: ReferenceClef, accidental: Accidental = 0) {
  const position = diatonic(parsePitch(low[clef])!) + step;
  const written = { letter: letters[floorMod(position, 7)], octave: Math.floor(position / 7), accidental };
  return clef === 'guitar' ? guitarSoundingPitch(written) : written;
}

export function pitchToDegree(pitch: SpelledPitch, tonic: SpelledPitch) {
  const difference = diatonic(pitch) - diatonic(tonic);
  const index = floorMod(difference, 7);
  const octave = Math.floor(difference / 7);
  const expected = spellDegree(tonic, String(index + 1));
  const accidental = semitoneIndex(pitch) - semitoneIndex(expected) - 12 * octave;
  const sign = accidental > 0 ? '♯'.repeat(accidental) : '♭'.repeat(-accidental);
  return { number: index + 1, octave, sign, solfege: sign + solfege[index] };
}
