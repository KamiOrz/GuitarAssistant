import { pitchAtString, standardTuning } from './guitar.ts';
import { parsePitch, pitchClass, semitoneIndex, type SpelledPitch } from './pitch.ts';

const guitarTunings = {
  standard: standardTuning,
  dropD: [parsePitch('D2')!, ...standardTuning.slice(1)],
};

const steelStringInlays = { single: [3, 5, 7, 9, 15, 17], double: [12] };
const electricInlays = { single: [...steelStringInlays.single, 19, 21], double: [12, 24] };
const compactUkuleleInlays = { single: [5, 7, 10], double: [] };
const ukuleleInlays = { single: [...compactUkuleleInlays.single, 12], double: [] };

export const instruments = {
  acoustic: { supportsCapo: true, tunings: guitarTunings, defaultFretCount: 20, fretCounts: [19, 20, 21] },
  electric: { supportsCapo: true, tunings: guitarTunings, defaultFretCount: 24, fretCounts: [21, 22, 24] },
  ukulele: {
    supportsCapo: false,
    defaultFretCount: 18,
    fretCounts: [12, 15, 17, 18, 19, 20],
    tunings: {
      highG: [parsePitch('G4')!, parsePitch('C4')!, parsePitch('E4')!, parsePitch('A4')!],
      lowG: [parsePitch('G3')!, parsePitch('C4')!, parsePitch('E4')!, parsePitch('A4')!],
    },
  },
  bass: {
    supportsCapo: false,
    defaultFretCount: 20,
    fretCounts: [20, 21, 22, 24],
    tunings: { bassStandard: [parsePitch('E1')!, parsePitch('A1')!, parsePitch('D2')!, parsePitch('G2')!] },
  },
};

export type Instrument = keyof typeof instruments;
export type TuningId = keyof typeof guitarTunings | 'highG' | 'lowG' | 'bassStandard';

export function fretInlayCount(instrument: Instrument, fretCount: number, fret: number): 0 | 1 | 2 {
  if (fret < 1 || fret > fretCount) return 0;

  const inlays = instrument === 'acoustic' ? steelStringInlays
    : instrument === 'ukulele' ? (fretCount === 12 ? compactUkuleleInlays : ukuleleInlays)
    : electricInlays;

  if (inlays.double.includes(fret)) return 2;
  return inlays.single.includes(fret) ? 1 : 0;
}

export interface StringPosition {
  readonly string: number;
  /** Physical fret counted from the nut, including when a capo is present. */
  readonly fret: number;
}

export interface FretboardNote extends StringPosition {
  readonly pitch: SpelledPitch;
}

export function tuningsFor(instrument: Instrument): Readonly<Partial<Record<TuningId, readonly SpelledPitch[]>>> {
  return instruments[instrument].tunings;
}

export function fretboardNotes(tuning: readonly SpelledPitch[], lastFret: number, capo: number): FretboardNote[] {
  return tuning.flatMap((_, index) => {
    const string = tuning.length - index;
    return Array.from({ length: lastFret - capo + 1 }, (_, offset) => ({
      string,
      fret: capo + offset,
      pitch: pitchAtString(tuning, string, offset, capo),
    }));
  });
}

export function findPositions(notes: readonly FretboardNote[], pitch: SpelledPitch, allOctaves: boolean): FretboardNote[] {
  const match = allOctaves ? pitchClass : semitoneIndex;
  const target = match(pitch);

  return notes
    .filter((note) => match(note.pitch) === target)
    .sort((a, b) => semitoneIndex(a.pitch) - semitoneIndex(b.pitch) || a.fret - b.fret || b.string - a.string);
}

export function positionKey({ string, fret }: StringPosition): string {
  return `${string}:${fret}`;
}

export function acousticFretboardFromSearch(params: URLSearchParams) {
  const count = Number(params.get('frets'));
  const fretCount = instruments.acoustic.fretCounts.includes(count) ? count : instruments.acoustic.defaultFretCount;
  const rawCapo = Number(params.get('capo'));
  const capo = Number.isSafeInteger(rawCapo) && rawCapo >= 0 && rawCapo <= fretCount ? rawCapo : 0;
  const string = Number(params.get('string'));
  const fret = Number(params.get('fret'));
  const selection = Number.isSafeInteger(string) && string >= 1 && string <= 6 && params.has('fret')
    && Number.isSafeInteger(fret) && fret >= capo && fret <= fretCount ? { string, fret } : null;
  return { capo, fretCount, selection };
}
