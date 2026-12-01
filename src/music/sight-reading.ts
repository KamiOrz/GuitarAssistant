import { fretboardNotes, instruments } from './fretboard.ts';
import { standardTuning } from './guitar.ts';
import { pitchFromStaff, staffStep, type ReferenceClef } from './note-reference.ts';
import { parsePitch, samePitch, sameSpelling, type Accidental, type SpelledPitch } from './pitch.ts';

export type SightMode = 'fret' | 'name' | 'staff';
export type SightRange = 'staff' | 'usual' | 'ledger';
export const sightRanges: Record<SightRange, readonly [number, number]> = { staff: [0, 8], usual: [-4, 12], ledger: [-8, 16] };
export const sightFretCount = instruments.acoustic.defaultFretCount;
export const sightBoard = fretboardNotes(standardTuning, sightFretCount, 0);
export const sightAccidentals: readonly Accidental[] = [0, -1, 1];

export function sightPool(clef: ReferenceClef, range: SightRange, mode: SightMode, chromatic: boolean, lastFret: number) {
  const [low, high] = sightRanges[range];
  const notes = Array.from({ length: high - low + 1 }, (_, index) => sightAccidentals.slice(chromatic ? 1 : 0, chromatic ? 3 : 1)
    .map((sign) => pitchFromStaff(low + index, clef, sign))).flat();
  return mode === 'fret' ? notes.filter((pitch) => sightBoard.some((note) => note.fret <= lastFret && samePitch(note.pitch, pitch))) : notes;
}

export function firstSightNote(pool: readonly SpelledPitch[], clef: ReferenceClef) {
  const concertE = parsePitch('E4')!;
  return pool.find((pitch) => sameSpelling(pitch, concertE))
    ?? [...pool].sort((a, b) => Math.abs(staffStep(a, clef) - 4) - Math.abs(staffStep(b, clef) - 4))[0];
}

export function sightGrade(mode: SightMode, question: SpelledPitch, answer: SpelledPitch) {
  const sound = samePitch(question, answer);
  const spelling = sameSpelling(question, answer);
  return { sound, spelling, correct: mode === 'fret' ? sound : spelling };
}
