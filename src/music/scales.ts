import { chordRoots, parseChordNotes, parseChordSymbol } from './chord-symbol.ts';
import { fretboardNotes, positionKey, type FretboardNote } from './fretboard.ts';
import { standardTuning } from './guitar.ts';
import { noteName, parsePitch, pitchClass, semitoneIndex, spellDegree, type SpelledPitch } from './pitch.ts';

export const scaleTypes = {
  major: '1 2 3 4 5 6 7',
  minor: '1 2 b3 4 5 b6 b7',
  harmonic: '1 2 b3 4 5 b6 7',
  melodic: '1 2 b3 4 5 6 7',
  majorPentatonic: '1 2 3 5 6',
  minorPentatonic: '1 b3 4 5 b7',
  blues: '1 b3 4 b5 5 b7',
  dorian: '1 2 b3 4 5 6 b7',
  phrygian: '1 b2 b3 4 5 b6 b7',
  lydian: '1 2 3 #4 5 6 7',
  mixolydian: '1 2 3 4 5 6 b7',
  locrian: '1 b2 b3 4 b5 b6 b7',
} as const;
export type ScaleType = keyof typeof scaleTypes;
export const scaleIds = Object.keys(scaleTypes) as ScaleType[];
export const scaleRoots = chordRoots;
export type ScaleTone = { degree: string; pitch: SpelledPitch };
export type Scale = { root: SpelledPitch; type: ScaleType; tones: ScaleTone[] };
export type ScalePosition = FretboardNote & { degree: string };
export type Pattern = { number: number; first: number; last: number; notes: ScalePosition[] };

const boxes = [
  [[5, 8], [5, 7], [5, 7], [5, 7], [5, 8], [5, 8]],
  [[8, 10], [7, 10], [7, 10], [7, 9], [8, 10], [8, 10]],
  [[10, 12], [10, 12], [10, 12], [9, 12], [10, 13], [10, 12]],
  [[12, 15], [12, 15], [12, 14], [12, 14], [13, 15], [12, 15]],
  [[15, 17], [15, 17], [14, 17], [14, 17], [15, 17], [15, 17]],
] as const;

const mod12 = (value: number) => ((value % 12) + 12) % 12;

export function createScale(root: string, type: ScaleType): Scale {
  const pitch = parsePitch(`${root}4`)!;
  return {
    root: pitch,
    type,
    tones: scaleTypes[type].split(' ').map((degree) => ({ degree, pitch: spellDegree(pitch, degree) })),
  };
}

export function scalePositions(scale: Scale, fretCount: number): ScalePosition[] {
  const byClass = new Map(scale.tones.map((tone) => [pitchClass(tone.pitch), tone]));
  return fretboardNotes(standardTuning, fretCount, 0).flatMap((note) => {
    const tone = byClass.get(pitchClass(note.pitch));
    if (!tone) return [];
    const octave = tone.pitch.octave + (semitoneIndex(note.pitch) - semitoneIndex(tone.pitch)) / 12;
    return [{ ...note, pitch: { ...tone.pitch, octave }, degree: tone.degree }];
  });
}

export function pentatonicPatterns(scale: Scale, positions: ScalePosition[], fretCount: number): Pattern[] {
  if (scale.type !== 'majorPentatonic' && scale.type !== 'minorPentatonic') return [];
  const major = scale.type === 'majorPentatonic';
  const shift = mod12(pitchClass(scale.root) - (major ? 0 : 9));
  const notes = new Map(positions.map((note) => [positionKey(note), note]));
  return boxes.flatMap((box, index) => {
    const number = major ? (index + 4) % 5 + 1 : index + 1;
    return [-24, -12, 0, 12].flatMap((octave) => {
      const frets = box.flat().map((fret) => fret + shift + octave);
      const first = Math.min(...frets);
      const last = Math.max(...frets);
      if (first < 0 || last > fretCount) return [];
      const pattern = box.flatMap((pair, i) => pair.map((fret) => notes.get(positionKey({ string: 6 - i, fret: fret + shift + octave }))!));
      return [{ number, first, last, notes: pattern }];
    });
  }).sort((a, b) => a.first - b.first);
}

export function scaleRoute(scale: Scale, positions: ScalePosition[], direction: 'up' | 'down' | 'return') {
  const ascending = direction !== 'down';
  const byPitch = new Map<number, ScalePosition[]>();
  for (const note of positions) {
    const index = semitoneIndex(note.pitch);
    const group = byPitch.get(index) ?? [];
    group.push(note);
    byPitch.set(index, group);
  }
  const indexes = [...byPitch.keys()].sort((a, b) => ascending ? a - b : b - a);
  const allowed = new Set(scale.tones.map(({ pitch }) => pitchClass(pitch)));
  let best: ScalePosition[] = [];
  for (const index of indexes) {
    const starts = byPitch.get(index)!.filter((note) => note.degree === '1');
    for (const start of starts) {
      const route = [start];
      for (let delta = 1; delta <= 24; delta++) {
        const next = index + (ascending ? delta : -delta);
        if (!allowed.has(mod12(next))) continue;
        const candidates = byPitch.get(next);
        if (!candidates) break;
        const previous = route.at(-1)!;
        const distance = (note: ScalePosition) => Math.abs(note.fret - previous.fret) + 2 * Math.abs(note.string - previous.string);
        const candidate = candidates.reduce((closest, note) => distance(note) < distance(closest) ? note : closest);
        route.push(candidate);
      }
      if (route.length > best.length) best = route;
    }
  }
  return direction === 'return' ? [...best, ...best.slice(0, -1).reverse()] : best;
}

export function scaleQuery(text: string, mode: 'notes' | 'chords'): SpelledPitch[] | null {
  if (mode === 'notes') return parseChordNotes(text);
  const parts = text.trim().split(/[\s,，;|–—]+(?![^()]*\))/u).filter(Boolean);
  const notes = new Map<number, SpelledPitch>();
  for (const part of parts) {
    const chord = parseChordSymbol(part);
    if (!chord || chord.alternatives) return null;
    for (const { pitch } of chord.tones) if (!notes.has(pitchClass(pitch))) notes.set(pitchClass(pitch), pitch);
  }
  return [...notes.values()];
}

export function findScales(input: readonly SpelledPitch[], lockedRoot?: string) {
  const inputClasses = new Set(input.map(pitchClass));
  return (lockedRoot ? [lockedRoot] : scaleRoots).flatMap((root) => scaleIds.map((type) => {
    const scale = createScale(root, type);
    const scaleClasses = new Set(scale.tones.map(({ pitch }) => pitchClass(pitch)));
    return {
      root: noteName(scale.root), type,
      matched: input.filter((pitch) => scaleClasses.has(pitchClass(pitch))),
      outside: input.filter((pitch) => !scaleClasses.has(pitchClass(pitch))),
      unused: scale.tones.filter(({ pitch }) => !inputClasses.has(pitchClass(pitch))).map(({ pitch }) => pitch),
    };
  })).sort((a, b) => a.outside.length - b.outside.length || a.unused.length - b.unused.length);
}
