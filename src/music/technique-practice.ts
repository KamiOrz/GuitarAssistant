import type { RouteArticulation } from './route-audio.ts';
import { pitchAtString, standardTuning } from './guitar.ts';
import { semitoneIndex, spellDegree } from './pitch.ts';

type StringNumber = 1 | 2 | 3 | 4 | 5 | 6;
type Motion = 'slide' | 'hammer' | 'pull' | 'bend' | 'vibrato' | 'harmonic' | 'mute';
type Grip = 'down' | 'up' | 'thumb' | 'index' | 'middle' | 'ring' | 'barre' | 'release' | 'shift';
type NoteInput = [StringNumber, number, 0 | 1 | 2 | 3 | 4, (Grip | Motion)?, string?];

const phrases = {
  alternate: [[3, 5, 1, 'down'], [3, 7, 3, 'up'], [2, 5, 1, 'down'], [2, 8, 4, 'up'], [1, 5, 1, 'down'], [1, 8, 4, 'up']],
  chromatic: [[6, 5, 1], [6, 6, 2], [6, 7, 3], [6, 8, 4], [5, 5, 1], [5, 6, 2], [5, 7, 3], [5, 8, 4]],
  arpeggio: [[5, 3, 3], [4, 2, 2], [3, 0, 0], [2, 1, 1], [1, 0, 0], [2, 1, 1]],
  fingerstyle: [[5, 3, 3, 'thumb'], [3, 0, 0, 'index'], [2, 1, 1, 'middle'], [1, 0, 0, 'ring'], [4, 2, 2, 'thumb'], [2, 1, 1, 'middle']],
  barre: [[1, 1, 1, 'barre'], [2, 1, 1], [3, 2, 2], [2, 1, 1], [1, 0, 0, 'release']],
  shifting: [[3, 5, 1], [3, 7, 3], [3, 9, 1, 'shift'], [3, 10, 2], [2, 8, 1], [2, 10, 3]],
  slide: [[3, 5, 1, 'slide', '2'], [3, 7, 1], [2, 5, 1], [2, 8, 4], [2, 5, 1]],
  legato: [[3, 5, 1], [3, 7, 3, 'hammer'], [3, 5, 1, 'pull'], [2, 5, 1], [2, 8, 4, 'hammer'], [2, 5, 1, 'pull']],
  bend: [[2, 8, 3, 'bend', '2'], [2, 8, 3, undefined, '2'], [2, 8, 3], [3, 7, 1]],
  vibrato: [[3, 7, 3, 'vibrato'], [3, 5, 1], [2, 8, 3, 'vibrato'], [2, 5, 1]],
  harmonics: [[6, 12, 0, 'harmonic'], [5, 12, 0, 'harmonic'], [3, 7, 0, 'harmonic', '12'], [2, 12, 0, 'harmonic'], [1, 12, 0, 'harmonic']],
  damping: [[6, 0, 0, 'mute'], [6, 0, 0, 'mute'], [6, 3, 1], [6, 0, 0, 'mute'], [5, 2, 1], [6, 0, 0]],
  economy: [[3, 5, 1, 'down'], [3, 7, 2, 'up'], [3, 9, 4, 'down'], [2, 6, 1, 'down'], [2, 8, 2, 'up'], [2, 10, 4, 'down']],
  sweep: [[3, 5, 3, 'down'], [2, 5, 2, 'down'], [1, 3, 1, 'down'], [1, 8, 4, 'hammer'], [1, 3, 1, 'pull'], [2, 5, 2, 'up'], [3, 5, 3, 'up']],
} satisfies Record<string, readonly NoteInput[]>;

export type Technique = keyof typeof phrases;
export const fundamentalTechniques: Technique[] = ['alternate', 'chromatic', 'arpeggio', 'fingerstyle', 'barre', 'shifting'];
export const advancedTechniques: Technique[] = ['slide', 'legato', 'bend', 'vibrato', 'harmonics', 'damping', 'economy', 'sweep'];

export function techniquePhrase(id: Technique) {
  const notes: readonly NoteInput[] = phrases[id];
  return notes.map(([string, fret, finger, action, interval]) => {
    const base = pitchAtString(standardTuning, string, fret, 0);
    const pitch = action === 'harmonic'
      ? spellDegree(pitchAtString(standardTuning, string, 0, 0), interval ?? '8')
      : action === 'slide' || action === 'bend' || !interval ? base : spellDegree(base, interval);
    const target = action === 'slide' || action === 'bend' ? spellDegree(base, interval ?? '2') : undefined;
    return {
      string, fret, finger, action, pitch, target,
      glideSemitones: target ? semitoneIndex(target) - semitoneIndex(base) : undefined,
    };
  });
}

export function techniqueArticulations(phrase: ReturnType<typeof techniquePhrase>): RouteArticulation[] {
  return phrase.map((note) => ({
    glideSemitones: note.glideSemitones,
    vibrato: note.action === 'vibrato',
    muted: note.action === 'mute',
    harmonic: note.action === 'harmonic',
    softAttack: note.action === 'hammer' || note.action === 'pull',
  }));
}
