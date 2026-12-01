import assert from 'node:assert/strict';
import { test } from 'node:test';
import { practiceFrame, practicePreset, practiceTimeline, transposePractice } from '../src/music/chord-practice.ts';
import { keyAt } from '../src/music/key-signatures.ts';

const settings = { meter: 4, countIn: 4, range: { first: 1, last: 2 }, startBpm: 60, capBpm: 68, increment: 5 };

test('count-in, upcoming chord, and tempo changes use one continuous pulse', () => {
  const timeline = practiceTimeline(practicePreset('change', keyAt(1)), 4);
  for (let pulse = 0; pulse <= 100; pulse++) {
    const frame = practiceFrame(timeline, settings, pulse);
    const beat = Math.max(pulse - 4, 0);
    assert.equal(frame.count, pulse < 4 ? pulse + 1 : null);
    assert.equal(frame.round, 1 + Math.floor(beat / 8));
    assert.equal(frame.slot, Math.floor(beat / 4) % 2);
    assert.equal(frame.next, 1 - frame.slot);
    assert.equal(frame.bpm, Math.min(60 + Math.floor(beat / 8) * 5, 68));
  }
});

test('subranges may start and finish inside a sustained chord', () => {
  const timeline = practiceTimeline([{ symbol: 'G', beats: 2 }, { symbol: 'D', beats: 6 }, { symbol: 'Em', beats: 4 }], 4);
  const options = { ...settings, countIn: 0, range: { first: 2, last: 2 } };
  for (let pulse = 0; pulse < 9; pulse++) {
    const actual = practiceFrame(timeline, options, pulse);
    assert.deepEqual([actual.slot, actual.next, actual.bar, actual.beat], [1, 1, 2, pulse % 4]);
  }
});

test('presets transpose by degree and manual transposition keeps extensions and slash bass', () => {
  assert.deepEqual(practicePreset('pop', keyAt(0)).map(({ symbol }) => symbol), ['C', 'G', 'Am', 'F']);
  assert.deepEqual(practicePreset('jazz', keyAt(0)).map(({ symbol }) => symbol), ['Dm7', 'G7', 'C', 'C']);
  const blues = practicePreset('blues', keyAt(1));
  assert.equal(blues.length, 12);
  assert.deepEqual([...new Set(blues.map(({ symbol }) => symbol))], ['G7', 'C7', 'D7']);
  assert.deepEqual(transposePractice([{ symbol: 'C/E', beats: 3 }, { symbol: 'Dm11', beats: 5 }], keyAt(0), keyAt(2)),
    [{ symbol: 'D/F♯', beats: 3 }, { symbol: 'Em11', beats: 5 }]);
});
