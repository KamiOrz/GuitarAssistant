import { parsePitch, pitchClass } from './pitch.ts';
import { guitarStrings, openCShape, pitchAtPosition, type GuitarShape } from './guitar.ts';

export type Mode = 'major' | 'minor';
export type Key = { tonic: string; mode: Mode };

export const maxCapoFret = 12;
export const keyTonics = ['C', 'C♯', 'D♭', 'D', 'E♭', 'D♯', 'E', 'F', 'F♯', 'G♭', 'G', 'A♭', 'G♯', 'A', 'B♭', 'A♯', 'B'];
const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const flatNotes = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const sharpNotes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const playableKeys: Record<Mode, readonly string[]> = {
  major: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'],
  minor: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'],
};
const commonShapes: Record<Mode, readonly string[]> = { major: ['C', 'D', 'E', 'G', 'A'], minor: ['A', 'D', 'E'] };

function mod12(value: number) { return ((value % 12) + 12) % 12; }
function noteClass(note: string) { return pitchClass(parsePitch(`${note}4`)!); }

export function sameKey(a: Key, b: Key) {
  return a.mode === b.mode && noteClass(a.tonic) === noteClass(b.tonic);
}

export function shiftKey(key: Key, semitones: number): Key {
  if (mod12(semitones) === 0) return key;
  return { tonic: playableKeys[key.mode][mod12(noteClass(key.tonic) + semitones)], mode: key.mode };
}

type Chord = { root: string; suffix: string; bass?: string };
export type ChordToken = { text: string; chord?: Chord; invalid?: true };

const chordPattern = /^([A-Ga-g](?:##|bb|♯♯|♭♭|[#♯b♭])?)(maj7|M7|m7|mMaj7|mM7|m7b5|dim7|ø7|7[#♯b♭]5|add9|madd9|sus[24]?|7sus4|dim|aug|m6|m9|m|maj|min|5|6|7|9|11|13)?(?:\/([A-Ga-g](?:##|bb|♯♯|♭♭|[#♯b♭])?))?$/u;

function normalizeNote(note: string) {
  return note[0].toUpperCase() + note.slice(1).replaceAll('#', '♯').replaceAll('b', '♭');
}

export function parseProgression(text: string): ChordToken[] {
  return text.split(/([\s|,;–—-]+)/u).filter(Boolean).map((part) => {
    if (/^[\s|,;–—-]+$/u.test(part) || /^N\.?C\.?$/iu.test(part)) return { text: part };
    const chord = chordPattern.exec(part);
    if (!chord) return { text: part, invalid: true };
    return {
      text: part,
      chord: { root: normalizeNote(chord[1]), suffix: chord[2] ?? '', bass: chord[3] ? normalizeNote(chord[3]) : undefined },
    };
  });
}

function transposeNote(note: string, from: Key, to: Key) {
  const degree = letters.indexOf(note[0]) - letters.indexOf(from.tonic[0]);
  const letter = letters[(letters.indexOf(to.tonic[0]) + degree + 7) % 7];
  const pitch = mod12(noteClass(note) + noteClass(to.tonic) - noteClass(from.tonic));
  const accidental = mod12(pitch - noteClass(letter));
  if (accidental === 0) return letter;
  if (accidental === 1) return letter + '♯';
  if (accidental === 11) return letter + '♭';
  if (accidental === 2) return letter + '♯♯';
  if (accidental === 10) return letter + '♭♭';
  return to.tonic.includes('♭') || ['F', 'D', 'G', 'C'].includes(to.tonic) && to.mode === 'minor'
    ? flatNotes[pitch] : sharpNotes[pitch];
}

export function convertProgression(tokens: readonly ChordToken[], from: Key, to: Key): ChordToken[] {
  if (from.tonic === to.tonic) return [...tokens];
  return tokens.map((token) => {
    if (!token.chord) return token;
    const { root, bass, suffix } = token.chord;
    const newRoot = transposeNote(root, from, to);
    const newBass = bass ? transposeNote(bass, from, to) : undefined;
    const formatted = newRoot + suffix + (newBass ? '/' + newBass : '');
    const ascii = /(?:^|\/)[A-Ga-g][#b]/u.test(token.text);
    return {
      text: ascii ? formatted.replaceAll('♯', '#').replaceAll('♭', 'b') : formatted,
      chord: { root: newRoot, bass: newBass, suffix },
    };
  });
}

const o = { fret: 0 } as const;
const finger = (fret: number, number: 1 | 2 | 3 | 4) => ({ fret, finger: number });
const shapes: Record<string, GuitarShape> = {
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

function chordId({ root, bass, suffix }: Chord) {
  const quality = suffix === 'min' ? 'm' : suffix === 'maj' ? '' : suffix;
  const rootClass = noteClass(root);
  // An explicit bass only uses the library voicing when it is the root.
  if (bass && noteClass(bass) !== rootClass) return;
  return [sharpNotes[rootClass], quality].join('');
}

export function getChordShape(chord: Chord): GuitarShape | undefined {
  const id = chordId(chord);
  return id ? shapes[id] : undefined;
}

export function shapePositions(shape: GuitarShape, capo: number) {
  return guitarStrings.map((string, index) => {
    const fingering = shape.strings[index];
    return fingering ? {
      string, fret: fingering.fret + capo, relativeFret: fingering.fret,
      pitch: pitchAtPosition({ string, fret: fingering.fret }, undefined, capo),
      finger: 'finger' in fingering ? fingering.finger : null,
    } : { string, fret: null };
  });
}

export type CapoPlan = {
  shape: Key; fret: number; open: number; barre: number; unknown: number;
  preferred: boolean; common: boolean;
};

export function recommendCapos({ target, source, progression, preferred, onlyPreferred, highest, includeOpen }: {
  target: Key; source: Key; progression: readonly ChordToken[]; preferred: Key | null;
  onlyPreferred: boolean; highest: number; includeOpen: boolean;
}): CapoPlan[] {
  const tonics = playableKeys[target.mode];
  const results: CapoPlan[] = [];
  for (const tonic of tonics) {
    const candidate = { tonic, mode: target.mode };
    const isPreferred = preferred !== null && sameKey(preferred, candidate);
    if (onlyPreferred && preferred && !isPreferred) continue;
    const shape = isPreferred ? preferred : sameKey(target, candidate) ? target : candidate;
    const first = mod12(noteClass(target.tonic) - noteClass(tonic));
    const spellings = new Map<string, GuitarShape | undefined>();
    for (const token of convertProgression(progression, source, shape)) {
      if (!token.chord) continue;
      const { root, bass, suffix } = token.chord;
      const quality = suffix === 'min' ? 'm' : suffix === 'maj' ? '' : suffix;
      const id = `${noteClass(root)}:${quality}:${bass ? noteClass(bass) : noteClass(root)}`;
      spellings.set(id, getChordShape(token.chord));
    }
    const voicings = [...spellings.values()];
    const open = voicings.filter((value) => value && !value.barres?.length).length;
    const barre = voicings.filter((value) => value?.barres?.length).length;
    const common = commonShapes[target.mode].includes(tonic);
    for (let fret = first; fret <= Math.min(highest, maxCapoFret); fret += 12) {
      if (includeOpen || fret > 0) {
        results.push({ shape, fret, open, barre, unknown: voicings.length - open - barre, preferred: isPreferred, common });
      }
    }
  }

  const containsChords = progression.some((token) => token.chord);
  return results.sort((a, b) => Number(b.preferred) - Number(a.preferred)
    || (containsChords ? b.open - a.open || a.barre - b.barre : Number(b.common) - Number(a.common))
    || a.fret - b.fret);
}
