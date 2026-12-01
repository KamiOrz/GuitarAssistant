export const rhythmValues = {
  half: 24, quarter: 12, dottedQuarter: 18, dottedEighth: 9, eighth: 6, sixteenth: 3,
  halfRest: 24, quarterRest: 12, eighthRest: 6, sixteenthRest: 3,
} as const;
export type RhythmValue = keyof typeof rhythmValues;
export type RhythmMeter = '4/4' | '3/4' | '6/8';
export const rhythmMeters: Record<RhythmMeter, { length: number; beat: number; unit: number }> = {
  '4/4': { length: 48, beat: 12, unit: 12 },
  '3/4': { length: 36, beat: 12, unit: 12 },
  '6/8': { length: 36, beat: 18, unit: 6 },
};

const patterns: Record<RhythmMeter, readonly RhythmValue[][]> = {
  '4/4': [
    ['quarter', 'dottedEighth', 'sixteenth', 'quarter', 'eighthRest', 'eighth'],
    ['eighth', 'eighth', 'dottedQuarter', 'eighthRest', 'quarter'],
    ['halfRest', 'quarter', 'sixteenth', 'sixteenth', 'eighth'],
  ],
  '3/4': [
    ['quarter', 'dottedEighth', 'sixteenth', 'eighthRest', 'eighth'],
    ['eighth', 'quarterRest', 'eighth', 'dottedEighth', 'sixteenth'],
    ['half', 'eighthRest', 'eighth'],
  ],
  '6/8': [
    ['dottedQuarter', 'eighth', 'eighthRest', 'eighth'],
    ['eighth', 'quarter', 'eighthRest', 'quarter'],
    ['dottedEighth', 'sixteenth', 'eighth', 'eighthRest', 'eighth', 'eighth'],
  ],
};

export function rhythmQuestion(meter: RhythmMeter, index: number) {
  const phrase = patterns[meter][index % patterns[meter].length];
  const marked = (index + 1) % phrase.length;
  return { phrase, marked, incomplete: phrase.slice(0, -1), completion: phrase.at(-1)! };
}

export function rhythmTicks(values: readonly RhythmValue[]) {
  return values.reduce((total, value) => total + rhythmValues[value], 0);
}

export function rhythmOnsets(values: readonly RhythmValue[]) {
  let tick = 0;
  return values.flatMap((value) => {
    const start = tick;
    tick += rhythmValues[value];
    return value.endsWith('Rest') ? [] : [start];
  });
}

export function rhythmDifferences(expected: readonly RhythmValue[], answer: readonly RhythmValue[]) {
  return Array.from({ length: Math.max(expected.length, answer.length) }, (_, index) => {
    const target = expected[index];
    const actual = answer[index];
    return { target, actual, equal: target === actual };
  });
}

export type TapMark = { expected: number; actual?: number; offset?: number };
export function matchRhythmTaps(expected: readonly number[], taps: readonly number[], latency = 0) {
  const spacing = Math.min(...expected.slice(1).map((time, index) => time - expected[index]));
  const window = Math.min(180, spacing * 0.47);
  const claimed = new Set<number>();
  const marks: TapMark[] = expected.map((time) => {
    let selected = -1;
    let error = Infinity;
    taps.forEach((tap, index) => {
      const offset = Math.abs(tap - latency - time);
      if (!claimed.has(index) && offset <= window && offset < error) {
        selected = index;
        error = offset;
      }
    });
    if (selected < 0) return { expected: time };
    claimed.add(selected);
    return { expected: time, actual: taps[selected], offset: Math.round(taps[selected] - latency - time) };
  });
  const extra = taps.filter((_, index) => !claimed.has(index));
  const tolerance = Math.min(65, window / 2);
  return { marks, extra, tolerance, correct: extra.length === 0 && marks.every((mark) => mark.offset !== undefined && Math.abs(mark.offset) <= tolerance) };
}

export function rhythmLatency(expected: readonly number[], taps: readonly number[]) {
  const samples = matchRhythmTaps(expected, taps).marks.flatMap(({ offset }) => offset === undefined ? [] : [offset]).sort((a, b) => a - b);
  if (samples.length < 3) return undefined;
  const middle = Math.floor(samples.length / 2);
  return samples.length % 2 === 1 ? samples[middle] : Math.round((samples[middle - 1] + samples[middle]) / 2);
}
