import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchRhythmTaps, rhythmDifferences, rhythmLatency, rhythmMeters, rhythmOnsets, rhythmQuestion, rhythmTicks } from '../src/music/rhythm-drill.ts';

test('every bar balances with dotted symbols and rests; the first gap is half a quarter beat', () => {
  for (const [meter, value] of Object.entries(rhythmMeters)) {
    for (let index = 0; index < 3; index++) assert.equal(rhythmTicks(rhythmQuestion(meter, index).phrase), value.length);
  }
  const { incomplete, phrase } = rhythmQuestion('4/4', 0);
  assert.equal(rhythmMeters['4/4'].length - rhythmTicks(incomplete), 6);
  assert.equal(rhythmTicks([...incomplete, 'eighthRest']), 48);
  assert.deepEqual(rhythmOnsets(phrase), [0, 12, 21, 24, 42]);
  assert.equal(rhythmMeters['6/8'].beat, 18);
});

test('dictation reports rests, wrong lengths, omissions and surplus', () => {
  const difference = rhythmDifferences(['quarter', 'dottedEighth', 'eighthRest'], ['quarter', 'eighth', 'eighth']);
  assert.deepEqual(difference.map(({ equal }) => equal), [true, false, false]);
  assert.equal(rhythmDifferences(['eighth'], [])[0].actual, undefined);
  assert.equal(rhythmDifferences([], ['quarter'])[0].target, undefined);
});

test('tap matching assigns each input once and reports calibrated early, late and missed onsets', () => {
  const result = matchRhythmTaps([1000, 1500, 2000, 2500], [940, 1015, 1620, 2530], 20);
  assert.deepEqual(result.marks.map(({ offset }) => offset), [-5, 100, undefined, 10]);
  assert.deepEqual(result.extra, [940]);
  assert.equal(result.correct, false);
  assert.equal(matchRhythmTaps([500, 1000], [520, 1020], 20).correct, true);
  assert.equal(rhythmLatency([500, 1000, 1500, 2000], [525, 1020, 1529, 2021]), 23);
  assert.equal(rhythmLatency([500, 1000, 1500], [515, 1020]), undefined);
});
