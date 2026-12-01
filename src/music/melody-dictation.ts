import { createScale } from './scales.ts';
import type { TheoryNote } from './theory-audio.ts';

export type MelodyMode = 'major' | 'minor';
export type MelodySize = 'short' | 'long';
export type MelodyPart = 'all' | 'first' | 'second';
export const melodyDegrees = [1, 2, 3, 4, 5, 6, 7] as const;
export const melodyLengths = [2, 3, 4, 6, 8] as const;
export type MelodyDegree = typeof melodyDegrees[number];
export type MelodyLength = typeof melodyLengths[number];
export type MelodyRegister = -1 | 0 | 1;
export type MelodyEvent = { degree: MelodyDegree; register: MelodyRegister; ticks: MelodyLength };
export type MelodyDraft = Omit<MelodyEvent, 'degree'> & { degree?: MelodyDegree };
type RawEvent = [MelodyDegree, MelodyLength, MelodyRegister?];

const groups: Record<MelodySize, readonly RawEvent[][]> = {
  short: [
    [[1, 4], [2, 2], [3, 6], [1, 4]],
    [[5, 4], [4, 3], [3, 3], [2, 2], [1, 4]],
    [[1, 2], [7, 2, -1], [1, 4], [5, 4], [1, 4]],
    [[3, 6], [4, 2], [5, 4], [1, 4]],
  ],
  long: [
    [[1, 4], [3, 4], [4, 2], [5, 2], [6, 4], [5, 6], [3, 4], [1, 6]],
    [[1, 4], [5, 6], [4, 2], [3, 4], [2, 4], [7, 2, -1], [1, 8], [1, 2]],
    [[3, 4], [5, 4], [1, 4, 1], [7, 4], [6, 4], [4, 2], [2, 2], [1, 8]],
  ],
};
const roots: Record<MelodyMode, readonly string[]> = { major: ['C', 'G', 'D', 'F'], minor: ['A', 'E', 'D', 'G'] };

export function melodyQuestion(index: number, mode: MelodyMode, size: MelodySize) {
  const root = roots[mode][index % roots[mode].length];
  const scale = createScale(root, mode);
  const tonic = { ...scale.root, octave: 3 };
  const events = groups[size][index % groups[size].length].map(([degree, ticks, register = 0]) => ({ degree, ticks, register }));
  return { root, mode, tonic, scale, events };
}

export type MelodyQuestion = ReturnType<typeof melodyQuestion>;

export function melodyPitch(question: MelodyQuestion, event: Pick<MelodyEvent, 'degree' | 'register'>) {
  const pitch = question.scale.tones[event.degree - 1].pitch;
  return { ...pitch, octave: pitch.octave + question.tonic.octave - question.scale.root.octave + event.register };
}

export function melodySegment(question: MelodyQuestion, part: MelodyPart) {
  const mid = Math.ceil(question.events.length / 2);
  const first = part === 'second' ? mid : 0;
  const end = part === 'first' ? mid : question.events.length;
  return { first, end };
}

export function melodyAudio(question: MelodyQuestion, entries: readonly MelodyDraft[], bpm: number, part: MelodyPart): TheoryNote[] {
  const { first, end } = melodySegment(question, part);
  const tickMs = 60000 / bpm / 4;
  let elapsed = 0;
  return entries.slice(first, end).flatMap((entry, index) => {
    const delay = elapsed;
    elapsed += entry.ticks * tickMs;
    return entry.degree === undefined ? [] : [{
      pitch: melodyPitch(question, { degree: entry.degree, register: entry.register }),
      delay, duration: tickMs * entry.ticks * 0.92, cue: first + index,
    }];
  });
}

export function gradeMelody(expected: readonly MelodyEvent[], entries: readonly MelodyDraft[]) {
  const rows = expected.map((target, index) => {
    const answer = entries[index];
    const missing = answer?.degree === undefined;
    return {
      target, answer, missing,
      pitch: !missing && answer.degree === target.degree && answer.register === target.register,
      rhythm: !missing && answer.ticks === target.ticks,
    };
  });
  const pitchCount = rows.filter(({ pitch }) => pitch).length;
  const rhythmCount = rows.filter(({ rhythm }) => rhythm).length;
  return { rows, pitchCount, rhythmCount, correct: pitchCount === expected.length && rhythmCount === expected.length };
}
