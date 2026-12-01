import { constructInterval, intervalBetween, intervalChoices, intervalPlaybackOrder } from './intervals.ts';
import { parsePitch, samePitch, sameSpelling, type SpelledPitch } from './pitch.ts';

export type IntervalDrillMode = 'read' | 'build' | 'hear';
export type IntervalLevel = 'common' | 'full';
export type IntervalChoice = typeof intervalChoices[number];
export const commonIntervals = intervalChoices.filter(([symbol]) => ['P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'P5', 'P8'].includes(symbol));
const roots = ['C4', 'G3', 'D4', 'A3', 'E4', 'B♭3', 'F4', 'G♯3'].map((name) => parsePitch(name)!);

export function intervalDrillQuestion(index: number, mode: IntervalDrillMode, level: IntervalLevel): [SpelledPitch, SpelledPitch] {
  if (mode === 'build' && index === 0) return [roots[0], constructInterval(roots[0], intervalChoices[3], -1)!];
  if (level === 'full' && mode !== 'build' && index < 2) {
    return [roots[0], constructInterval(roots[0], intervalChoices[6 + index], 1)!];
  }
  const options = level === 'common' ? commonIntervals : intervalChoices;
  const choice = options[(index * 5 + 1) % options.length];
  const direction = index % 2 === 0 ? 1 : -1;
  const root = roots[index % roots.length];
  const target = constructInterval(root, choice, direction);
  return target ? [root, target] : [roots[0], constructInterval(roots[0], choice, direction)!];
}

export function intervalDrillOptions(level: IntervalLevel, mode: IntervalDrillMode) {
  const options = level === 'common' ? commonIntervals : intervalChoices;
  return options.filter(([key]) => mode !== 'hear' || key !== 'd5');
}

export function scoreIntervalChoice(mode: 'read' | 'hear', pair: readonly [SpelledPitch, SpelledPitch], choice: IntervalChoice) {
  const actual = intervalBetween(...pair);
  return mode === 'read' ? actual.symbol === choice[0] : actual.semitones === choice[2];
}

export function scoreIntervalConstruction(pair: readonly [SpelledPitch, SpelledPitch], answer: SpelledPitch) {
  return { sound: samePitch(pair[1], answer), spelling: sameSpelling(pair[1], answer) };
}

export function arrangeIntervalAudio(pair: readonly [SpelledPitch, SpelledPitch], mode: 'up' | 'down' | 'together') {
  return intervalPlaybackOrder(pair, mode).map((index, step) => ({ pitch: pair[index], delay: mode === 'together' ? 0 : step * 430 }));
}
