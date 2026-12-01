import { semitoneIndex, type Accidental, type NoteLetter, type SpelledPitch } from './pitch.ts';

const letters: readonly NoteLetter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const baselines = [0, 2, 4, 5, 7, 9, 11];
export const intervalChoices = [
  ['P1', 1, 0], ['m2', 2, 1], ['M2', 2, 2], ['m3', 3, 3], ['M3', 3, 4], ['P4', 4, 5],
  ['A4', 4, 6], ['d5', 5, 6], ['P5', 5, 7], ['m6', 6, 8], ['M6', 6, 9], ['m7', 7, 10],
  ['M7', 7, 11], ['P8', 8, 12],
] as const;

function writtenIndex(note: SpelledPitch) {
  return note.octave * 7 + letters.indexOf(note.letter);
}

export function intervalBetween(first: SpelledPitch, second: SpelledPitch) {
  const steps = writtenIndex(second) - writtenIndex(first);
  const halfSteps = semitoneIndex(second) - semitoneIndex(first);
  const distance = Math.abs(steps);
  const degreeClass = distance % 7;
  const expected = baselines[degreeClass] + 12 * Math.floor(distance / 7);
  const alteration = (steps < 0 ? -halfSteps : steps > 0 ? halfSteps : Math.abs(halfSteps)) - expected;
  const perfectFamily = degreeClass === 0 || degreeClass === 3 || degreeClass === 4;
  let quality: string;
  if (alteration > 0) quality = 'A'.repeat(alteration);
  else if (alteration === 0) quality = perfectFamily ? 'P' : 'M';
  else if (alteration === -1 && !perfectFamily) quality = 'm';
  else quality = 'd'.repeat(-alteration - (perfectFamily ? 0 : 1));

  return {
    degree: distance + 1,
    semitones: Math.abs(halfSteps),
    direction: Math.sign(halfSteps),
    quality,
    symbol: `${quality}${distance + 1}`,
  };
}

export function constructInterval(root: SpelledPitch, choice: typeof intervalChoices[number], direction: 1 | -1): SpelledPitch | null {
  const [, degree, semitones] = choice;
  const index = writtenIndex(root) + (degree - 1) * direction;
  const natural: SpelledPitch = { letter: letters[((index % 7) + 7) % 7], octave: Math.floor(index / 7), accidental: 0 };
  const accidental = semitoneIndex(root) + semitones * direction - semitoneIndex(natural);
  if (Math.abs(accidental) > 2) return null;
  return { ...natural, accidental: accidental as Accidental };
}

export function invertInterval(first: SpelledPitch, second: SpelledPitch): [SpelledPitch, SpelledPitch] {
  const [lower, upper] = writtenIndex(first) < writtenIndex(second)
    || writtenIndex(first) === writtenIndex(second) && semitoneIndex(first) <= semitoneIndex(second)
    ? [first, second] : [second, first];
  const octaves = Math.max(1, Math.ceil((writtenIndex(upper) - writtenIndex(lower)) / 7));
  return [upper, { ...lower, octave: lower.octave + octaves }];
}

export function intervalPlaybackOrder(pair: readonly [SpelledPitch, SpelledPitch], mode: 'up' | 'down' | 'together') {
  const [a, b] = pair;
  const difference = semitoneIndex(b) - semitoneIndex(a);
  if (mode === 'together') return difference === 0 ? [0] : [0, 1];
  return (mode === 'up' ? difference >= 0 : difference <= 0) ? [0, 1] : [1, 0];
}
