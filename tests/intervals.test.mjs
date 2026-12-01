import assert from 'node:assert/strict';
import { test } from 'node:test';
import { constructInterval, intervalBetween, intervalChoices, intervalPlaybackOrder, invertInterval } from '../src/music/intervals.ts';
import { formatPitch, parsePitch } from '../src/music/pitch.ts';

const pair = (first, second) => [parsePitch(first), parsePitch(second)];

test('analyzes spelling, distance, compound intervals and enharmonic unisons', () => {
  for (const [a, b, symbol, semitones] of [
    ['C4', 'F♯4', 'A4', 6], ['C4', 'G♭4', 'd5', 6], ['C4', 'E5', 'M10', 16],
    ['B♯3', 'C4', 'd2', 0], ['F♭4', 'G♯4', 'AA2', 4], ['C4', 'C4', 'P1', 0],
  ]) {
    const calculated = intervalBetween(...pair(a, b));
    assert.equal(calculated.symbol, symbol);
    assert.equal(calculated.semitones, semitones);
    assert.equal(intervalBetween(...pair(b, a)).symbol, symbol);
  }
});

test('builds each common interval in both directions with an exact spelling', () => {
  for (const choice of intervalChoices) for (const direction of [1, -1]) {
    const root = parsePitch('C4');
    const end = constructInterval(root, choice, direction);
    assert.equal(intervalBetween(root, end).symbol, choice[0]);
    assert.equal(intervalBetween(root, end).direction, choice[2] === 0 ? 0 : direction);
  }
  assert.equal(formatPitch(constructInterval(parsePitch('C4'), intervalChoices[3], -1)), 'A3');
  assert.equal(constructInterval(parsePitch('C𝄪4'), intervalChoices[6], 1), null);
});

test('inverts simple and compound intervals and switches playback by sounding register', () => {
  for (const [a, b, expected] of [
    ['C4', 'F♯4', 'd5'], ['G♭4', 'C4', 'A4'], ['C4', 'E5', 'm6'], ['E4', 'E5', 'P1'], ['C4', 'C4', 'P8'],
  ]) assert.equal(intervalBetween(...invertInterval(...pair(a, b))).symbol, expected);
  assert.deepEqual(intervalPlaybackOrder(pair('C4', 'A3'), 'up'), [1, 0]);
  assert.deepEqual(intervalPlaybackOrder(pair('C4', 'A3'), 'down'), [0, 1]);
  assert.deepEqual(intervalPlaybackOrder(pair('F♯4', 'G♭4'), 'together'), [0]);
});
