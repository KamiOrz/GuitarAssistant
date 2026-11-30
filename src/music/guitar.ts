import { parsePitch, semitoneIndex, type SpelledPitch } from './pitch.ts';

export const guitarStrings = [6, 5, 4, 3, 2, 1] as const;
export type GuitarString = (typeof guitarStrings)[number];
type SixStrings<T> = readonly [T, T, T, T, T, T];
export type GuitarTuning = SixStrings<SpelledPitch>;
export type FrettingFinger = 1 | 2 | 3 | 4;

export interface GuitarPosition {
  readonly string: GuitarString;
  /** Fret counted from the nut or capo. Zero means open. */
  readonly fret: number;
}

export type StringFingering = { readonly fret: 0 } | {
  readonly fret: number;
  readonly finger: FrettingFinger;
};

export interface GuitarShape {
  /** Sixth string to first string. Null means mute. */
  readonly strings: SixStrings<StringFingering | null>;
  /** First fret of the playing position, counted from the nut or capo. */
  readonly positionFret?: number;
  readonly barres?: readonly {
    readonly fret: number;
    readonly fromString: GuitarString;
    readonly toString: GuitarString;
    readonly finger: FrettingFinger;
  }[];
}

export const standardTuning: GuitarTuning = [
  parsePitch('E2')!, parsePitch('A2')!, parsePitch('D3')!,
  parsePitch('G3')!, parsePitch('B3')!, parsePitch('E4')!,
];

export const openCShape: GuitarShape = {
  strings: [null, { fret: 3, finger: 3 }, { fret: 2, finger: 2 }, { fret: 0 }, { fret: 1, finger: 1 }, { fret: 0 }],
  positionFret: 1,
};

const chromaticNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function pitchAtPosition(
  { string, fret }: GuitarPosition,
  tuning: GuitarTuning = standardTuning,
  capo = 0,
): SpelledPitch {
  return pitchAtString(tuning, string, fret, capo);
}

/** Tuning is ordered from the highest string number to string 1. */
export function pitchAtString(
  tuning: readonly SpelledPitch[],
  string: number,
  fret: number,
  capo = 0,
): SpelledPitch {
  if (!Number.isSafeInteger(string) || string < 1 || string > tuning.length) {
    throw new RangeError('The string number is outside this tuning.');
  }
  if (!Number.isSafeInteger(fret) || fret < 0 || !Number.isSafeInteger(capo) || capo < 0 ||
      !Number.isSafeInteger(fret + capo)) {
    throw new RangeError('Fret and capo must be nonnegative integers.');
  }

  const openPitch = tuning[tuning.length - string];
  if (fret === 0 && capo === 0) return openPitch;

  const index = semitoneIndex(openPitch) + fret + capo;
  const name = chromaticNames[((index % 12) + 12) % 12];
  const pitch = parsePitch(`${name}${Math.floor(index / 12) - 1}`);
  if (!pitch) throw new RangeError('The resulting pitch is outside the supported range.');
  return pitch;
}

export function pitchesForShape(
  shape: GuitarShape,
  tuning: GuitarTuning = standardTuning,
  capo = 0,
): readonly (SpelledPitch | null)[] {
  return guitarStrings.map((string, index) => {
    const fingering = shape.strings[index];
    return fingering ? pitchAtPosition({ string, fret: fingering.fret }, tuning, capo) : null;
  });
}
