import { openCShape, type GuitarShape } from './guitar.ts';

const o = { fret: 0 } as const;
const finger = (fret: number, number: 1 | 2 | 3 | 4) => ({ fret, finger: number });
export const capoShapes: Readonly<Record<string, GuitarShape>> = {
  C: openCShape,
  D: { strings: [null, null, o, finger(2, 1), finger(3, 3), finger(2, 2)] },
  E: { strings: [o, finger(2, 2), finger(2, 3), finger(1, 1), o, o] },
  G: { strings: [finger(3, 2), finger(2, 1), o, o, o, finger(3, 3)] },
  A: { strings: [null, o, finger(2, 1), finger(2, 2), finger(2, 3), o] },
  Am: { strings: [null, o, finger(2, 2), finger(2, 3), finger(1, 1), o] },
  Dm: { strings: [null, null, o, finger(2, 2), finger(3, 3), finger(1, 1)] },
  Em: { strings: [o, finger(2, 2), finger(2, 3), o, o, o] },
  F: {
    strings: [finger(1, 1), finger(3, 3), finger(3, 4), finger(2, 2), finger(1, 1), finger(1, 1)],
    barres: [{ fret: 1, fromString: 6, toString: 1, finger: 1 }],
  },
  Bm: {
    strings: [null, finger(2, 1), finger(4, 3), finger(4, 4), finger(3, 2), finger(2, 1)],
    barres: [{ fret: 2, fromString: 5, toString: 1, finger: 1 }],
  },
};

export const openChordNames = ['C', 'D', 'E', 'G', 'A', 'Dm', 'Em', 'Am', 'D7', 'E7', 'G7', 'A7'] as const;

export const curatedChords: Readonly<Record<string, readonly GuitarShape[]>> = {
  ...Object.fromEntries(Object.entries(capoShapes).map(([name, shape]) => [name, [shape]])),
  G: [capoShapes.G, { strings: [finger(3, 2), finger(2, 1), o, o, finger(3, 3), finger(3, 4)] }],
  D7: [{ strings: [null, null, o, finger(2, 2), finger(1, 1), finger(2, 3)] }],
  E7: [{ strings: [o, finger(2, 2), o, finger(1, 1), o, o] }],
  G7: [{ strings: [finger(3, 3), finger(2, 2), o, o, o, finger(1, 1)] }],
  A7: [{ strings: [null, o, finger(2, 2), o, finger(2, 3), o] }],
  'C/E': [{ strings: [o, finger(3, 3), finger(2, 2), o, finger(1, 1), o] }],
  'D/F♯': [{ strings: [finger(2, 1), null, o, finger(2, 2), finger(3, 4), finger(2, 3)] }],
};
