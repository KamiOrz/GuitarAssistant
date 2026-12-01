import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangeIntervalAudio, intervalDrillOptions, intervalDrillQuestion, scoreIntervalChoice, scoreIntervalConstruction } from '../src/music/interval-drill.ts';
import { intervalBetween, intervalChoices } from '../src/music/intervals.ts';
import { formatPitch, parsePitch } from '../src/music/pitch.ts';

test('notation distinguishes the two tritone spellings while ear answers match actual half steps', () => {
  const fourth = intervalDrillQuestion(0, 'read', 'full');
  const fifth = intervalDrillQuestion(1, 'read', 'full');
  assert.deepEqual(fourth.map(formatPitch), ['C4', 'F♯4']);
  assert.deepEqual(fifth.map(formatPitch), ['C4', 'G♭4']);
  assert.equal(scoreIntervalChoice('read', fifth, intervalChoices[6]), false);
  assert.equal(scoreIntervalChoice('hear', fifth, intervalChoices[6]), true);
  assert.equal(intervalDrillOptions('full', 'hear').filter(([, , halfSteps]) => halfSteps === 6).length, 1);
});

test('construction uses the actual octave and preserves enharmonic spelling', () => {
  const pair = intervalDrillQuestion(0, 'build', 'full');
  assert.deepEqual(pair.map(formatPitch), ['C4', 'A3']);
  assert.deepEqual(scoreIntervalConstruction(pair, parsePitch('B𝄫3')), { sound: true, spelling: false });
  assert.deepEqual(scoreIntervalConstruction(pair, parsePitch('A4')), { sound: false, spelling: false });
  for (const level of ['common', 'full']) for (const mode of ['read', 'build', 'hear']) {
    for (let index = 0; index < 60; index++) {
      const question = intervalDrillQuestion(index, mode, level);
      assert.ok(intervalDrillOptions(level, 'read').some(([code]) => code === intervalBetween(...question).symbol));
      assert.deepEqual(question, intervalDrillQuestion(index, mode, level));
    }
  }
});

test('replay sorts the same sounding notes and collapses a simultaneous unison', () => {
  const pair = intervalDrillQuestion(0, 'build', 'full');
  assert.deepEqual(arrangeIntervalAudio(pair, 'up').map(({ pitch, delay }) => [formatPitch(pitch), delay]), [['A3', 0], ['C4', 430]]);
  assert.deepEqual(arrangeIntervalAudio(pair, 'down').map(({ pitch, delay }) => [formatPitch(pitch), delay]), [['C4', 0], ['A3', 430]]);
  assert.deepEqual(arrangeIntervalAudio(pair, 'together').map(({ delay }) => delay), [0, 0]);
  assert.equal(arrangeIntervalAudio([parsePitch('G♭4'), parsePitch('F♯4')], 'together').length, 1);
});
