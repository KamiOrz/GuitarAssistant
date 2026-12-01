export const strumDivisions = {
  quarter: [0],
  eighth: [0, 1 / 2],
  sixteenth: [0, 1 / 4, 1 / 2, 3 / 4],
  triplet: [0, 1 / 3, 2 / 3],
  swing: [0, 2 / 3],
} as const;

export type StrumDivision = keyof typeof strumDivisions;
export type StrumStroke = 'down' | 'up' | 'mute' | 'rest';
export type StrumCell = { stroke: StrumStroke; accent: boolean };
export type StrumBar = StrumCell[];
export const emptyStrum: StrumCell = { stroke: 'rest', accent: false };

export function blankStrumBar(beats: number, division: StrumDivision): StrumBar {
  return Array.from({ length: beats * strumDivisions[division].length }, () => ({ ...emptyStrum }));
}

export function initialStrum(): StrumBar {
  const strokes: StrumStroke[] = ['down', 'rest', 'down', 'up', 'mute', 'up', 'rest', 'up'];
  return strokes.map((stroke, index) => ({ stroke, accent: index === 0 || index === 5 }));
}

export function remapStrumBar(bar: StrumBar, before: StrumDivision, after: StrumDivision, beats: number): StrumBar {
  const old = strumDivisions[before];
  const offsets: readonly number[] = strumDivisions[after];
  const next = blankStrumBar(beats, after);
  bar.forEach((cell, index) => {
    if (cell.stroke === 'rest') return;
    const beat = Math.floor(index / old.length);
    if (beat >= beats) return;
    const offset = old[index % old.length];
    const slot = offsets.reduce((best, time, i) => Math.abs(time - offset) < Math.abs(offsets[best] - offset) ? i : best, 0);
    const target = beat * offsets.length + slot;
    if (next[target].stroke === 'rest' || cell.accent) next[target] = cell;
  });
  return next;
}

export function strumBeat(bars: readonly StrumBar[], meter: number, pulse: number, countIn: number, first: number, last: number) {
  const count = pulse < countIn ? pulse + 1 : null;
  const elapsed = Math.max(0, pulse - countIn);
  const length = (last - first + 1) * meter;
  const bar = first + Math.floor(elapsed % length / meter);
  const beat = elapsed % meter;
  return { bar, beat, count, round: Math.floor(elapsed / length) + 1, cells: bars[bar] };
}

export function strumStringOrder<T>(strings: readonly (T | null)[], stroke: StrumStroke): T[] {
  if (stroke === 'rest') return [];
  const played = strings.filter((note): note is T => note !== null);
  return stroke === 'up' ? played.reverse() : played;
}
