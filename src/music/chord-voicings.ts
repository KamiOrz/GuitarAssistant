import { curatedChords } from './chord-shapes.ts';
import { guitarStrings, pitchesForShape, standardTuning, type FrettingFinger, type GuitarShape, type StringFingering } from './guitar.ts';
import { pitchClass, semitoneIndex, type SpelledPitch } from './pitch.ts';
import type { ChordDefinition } from './chord-symbol.ts';

export type VoicingPosition = 'any' | 'open' | 'barre' | 'upper';
export type VoicingFilters = {
  fretCount: number;
  position: VoicingPosition;
  maxSpan: number;
  allowBarre: boolean;
  completeOnly: boolean;
  bass?: SpelledPitch;
};

export type Voicing = {
  key: string;
  shape: GuitarShape;
  pitches: readonly (SpelledPitch | null)[];
  lowest: SpelledPitch;
  omitted: ChordDefinition['tones'];
  curated: boolean;
  span: number;
};

const openIndexes = standardTuning.map(semitoneIndex);
const bit = (pc: number) => 1 << pc;
const maxResults = 96;

type Grip = { fret: number; first: number; last: number };

function assignFingers(frets: readonly number[], allowBarre: boolean, requireBarre: boolean): GuitarShape | undefined {
  const pressed = frets.flatMap((fret, string) => fret > 0 ? [string] : []);
  if (pressed.length > 4 && !allowBarre) return;
  const grips: Grip[] = [];

  function solve(used: number, hasBarre: boolean): boolean {
    if (used === (1 << pressed.length) - 1) return !requireBarre || hasBarre;
    if (grips.length === 4) return false;
    const offset = pressed.findIndex((_, index) => !(used & (1 << index)));
    const first = pressed[offset];
    const fret = frets[first];
    grips.push({ fret, first, last: first });
    if (solve(used | (1 << offset), hasBarre)) return true;
    grips.pop();
    if (!allowBarre) return false;
    let covered = 1 << offset;
    for (let last = first + 1; last < frets.length && frets[last] >= fret; last++) {
      if (frets[last] !== fret) continue;
      covered |= 1 << pressed.indexOf(last);
      grips.push({ fret, first, last });
      if (solve(used | covered, true)) return true;
      grips.pop();
    }
    return false;
  }

  if (!solve(0, false)) return;
  grips.sort((a, b) => a.fret - b.fret || a.first - b.first);
  const strings = frets.map((fret, index): StringFingering | null => {
    if (fret < 0) return null;
    if (fret === 0) return { fret: 0 };
    const gripIndex = grips.findIndex((grip) => grip.fret === fret && grip.first <= index && grip.last >= index);
    return { fret, finger: (gripIndex + 1) as FrettingFinger };
  }) as unknown as GuitarShape['strings'];
  const barres = grips.flatMap(({ fret, first, last }, index) => first === last ? [] : [{
    fret, fromString: guitarStrings[first], toString: guitarStrings[last], finger: (index + 1) as FrettingFinger,
  }]);
  return { strings, barres };
}

export function findChordVoicings(chord: ChordDefinition, filters: VoicingFilters): Voicing[] {
  const result: { voicing: Voicing; score: number }[] = [];
  const seen = new Set<string>();
  const bass = chord.bass ?? filters.bass;
  const bassClass = bass ? pitchClass(bass) : undefined;
  const available = chord.tones.reduce((mask, tone) => mask | bit(pitchClass(tone.pitch)), 0);
  const allowed = available | (bassClass === undefined ? 0 : bit(bassClass));
  const required = chord.tones.reduce((mask, tone) => filters.completeOnly || tone.required ? mask | bit(pitchClass(tone.pitch)) : mask, 0)
    | (bassClass === undefined ? 0 : bit(bassClass));
  if (required.toString(2).replaceAll('0', '').length > 6) return [];

  function add(shape: GuitarShape, curated: boolean, frets: readonly number[], lowestIndex: number, present: number) {
    const key = frets.join(',');
    if (seen.has(key)) return;
    const pressed = frets.filter((fret) => fret > 0);
    const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
    const firstFret = pressed.length ? Math.min(...pressed) : 0;
    const barre = Boolean(shape.barres?.length);
    if ((present & required) !== required || (present & ~allowed) !== 0
      || (bassClass !== undefined && lowestIndex % 12 !== bassClass)
      || span > filters.maxSpan || frets.some((fret) => fret > filters.fretCount)
      || (!filters.allowBarre && barre) || (filters.position === 'barre' && !barre)
      || (filters.position === 'open' && (!frets.includes(0) || firstFret > 4 || Math.max(...frets) > 4))
      || (filters.position === 'upper' && firstFret < 5)) return;

    seen.add(key);
    const pitches = pitchesForShape(shape);
    const lowest = pitches.find((pitch) => pitch && semitoneIndex(pitch) === lowestIndex)!;
    const omitted = chord.tones.filter((tone) => !(present & bit(pitchClass(tone.pitch))));
    const firstString = frets.findIndex((fret) => fret >= 0);
    let lastString = frets.length - 1;
    while (frets[lastString] < 0) lastString--;
    const gap = frets.slice(firstString, lastString + 1).filter((fret) => fret < 0).length;
    const score = Number(!curated) * 35 + omitted.length * 240 + Number(barre) * 6 + span * 3 + firstFret * 0.65
      + Number(lowestIndex % 12 !== pitchClass(chord.root)) * 6 + gap * 10 + frets.filter((fret) => fret < 0).length * 1.1;
    result.push({ score, voicing: { key, shape, pitches, lowest, omitted, curated, span } });
  }

  for (const shape of curatedChords[chord.name] ?? []) {
    const frets = shape.strings.map((entry) => entry?.fret ?? -1);
    const indexes = frets.flatMap((fret, index) => fret < 0 ? [] : [openIndexes[index] + fret]);
    add(shape, true, frets, Math.min(...indexes), indexes.reduce((mask, note) => mask | bit(note % 12), 0));
  }

  const candidates = openIndexes.map((open) => [-1, ...Array.from({ length: filters.fretCount + 1 }, (_, fret) => fret)
    .filter((fret) => allowed & bit((open + fret) % 12))
    .filter((fret) => filters.position === 'open' ? fret <= 4 : filters.position !== 'upper' || fret === 0 || fret >= 5)]);
  const availableAfter = Array<number>(7).fill(0);
  for (let string = 5; string >= 0; string--) {
    availableAfter[string] = candidates[string].reduce((mask, fret) => fret < 0 ? mask
      : mask | bit((openIndexes[string] + fret) % 12), availableAfter[string + 1]);
  }

  const frets: number[] = [];
  function visit(index: number, present: number, low: number, high: number, lowestIndex: number) {
    if (((present | availableAfter[index]) & required) !== required) return;
    if (index === 6) {
      if (lowestIndex === Infinity || (bassClass !== undefined && lowestIndex % 12 !== bassClass)
        || seen.has(frets.join(',')) || (filters.position === 'upper' && low === Infinity)) return;
      const shape = assignFingers(frets, filters.allowBarre, filters.position === 'barre');
      if (shape) add(shape, false, frets, lowestIndex, present);
      return;
    }

    for (const fret of candidates[index]) {
      const nextLow = fret > 0 ? Math.min(low, fret) : low;
      const nextHigh = fret > 0 ? Math.max(high, fret) : high;
      if (nextHigh - nextLow > filters.maxSpan) continue;
      frets[index] = fret;
      const indexAtFret = openIndexes[index] + fret;
      visit(index + 1, fret < 0 ? present : present | bit(indexAtFret % 12), nextLow, nextHigh,
        fret < 0 ? lowestIndex : Math.min(lowestIndex, indexAtFret));
    }
  }

  visit(0, 0, Infinity, 0, Infinity);
  return result.sort((a, b) => a.score - b.score).slice(0, maxResults).map(({ voicing }) => voicing);
}
