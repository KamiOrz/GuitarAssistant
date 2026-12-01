import { parseChordSymbol, spellChordPitch } from './chord-symbol.ts';
import { fretboardNotes } from './fretboard.ts';
import { standardTuning } from './guitar.ts';
import { pitchClass, semitoneIndex } from './pitch.ts';
import { scalePositions, scaleRoute, type Scale, type ScalePosition } from './scales.ts';

export const triadKinds = ['', 'm', 'dim', 'aug'] as const;
export type TriadKind = (typeof triadKinds)[number];
export type Inversion = 0 | 1 | 2;
export type RouteDirection = 'up' | 'down' | 'return';

export function threeStringVoicings(root: string, quality: TriadKind, lowString: number, first: number, last: number, preferred: number) {
  const chord = parseChordSymbol(root + quality);
  if (!chord) return [[], [], []] as ScalePosition[][][];
  const notes = fretboardNotes(standardTuning, last, 0).filter((note) => note.fret >= first);
  const indexes = chord.tones.map(({ pitch }) => pitchClass(pitch));
  const groups = [lowString, lowString - 1, lowString - 2].map((string) => notes.filter((note) => note.string === string));
  return ([0, 1, 2] as const).map((inversion) => {
    const played = groups.map((group, index) => group.filter(({ pitch }) => pitchClass(pitch) === indexes[(index + inversion) % 3]));
    const choices = played[0].flatMap((bass) => played[1].flatMap((middle) => played[2]
      .filter((treble) => semitoneIndex(bass.pitch) < semitoneIndex(middle.pitch)
        && semitoneIndex(middle.pitch) < semitoneIndex(treble.pitch)
        && semitoneIndex(treble.pitch) - semitoneIndex(bass.pitch) < 12)
      .map((treble) => {
        const fingers = [bass, middle, treble].filter(({ fret }) => fret > 0).map(({ fret }) => fret);
        const start = fingers.length ? Math.min(...fingers) : 0;
        const span = fingers.length ? Math.max(...fingers) - start : 0;
        const route = [bass, middle, treble].map((entry, index) => ({
          ...entry, degree: chord.tones[(index + inversion) % 3].degree, pitch: spellChordPitch(chord, entry.pitch),
        }));
        return { start, span, route };
      })));
    return choices.filter(({ span }) => span <= 5)
      .sort((a, b) => Math.abs(a.start - preferred) - Math.abs(b.start - preferred) || a.span - b.span || a.start - b.start)
      .map(({ route }) => route);
  });
}

export function practiceScaleRoute(scale: Scale, lowString: number, first: number, last: number, direction: RouteDirection) {
  const notes = scalePositions(scale, last).filter(({ string, fret }) => fret >= first && string <= lowString && string >= lowString - 2);
  return scaleRoute(scale, notes, direction);
}

export function orientArpeggio(route: readonly ScalePosition[], direction: RouteDirection) {
  if (direction === 'down') return [...route].reverse();
  if (direction === 'return') return [...route, ...route.slice(0, -1).reverse()];
  return [...route];
}
