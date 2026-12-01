import assert from 'node:assert/strict';
import test from 'node:test';
import { alignRegion, clockText, moveBoundary, playPosition, snapTime } from '../src/music/audio-timeline.ts';
import { analyseAudio } from '../src/music/audio-analysis.ts';

test('A/B points snap in source time and retain a usable region at edges', () => {
  assert.equal(snapTime(1.18, { bpm: 120, offset: 0.1 }), 1.1);
  assert.deepEqual(alignRegion({ a: 1, b: 3 }, 8, { bpm: 120, offset: 0.2 }), { a: 1.2, b: 3.2 });
  assert.deepEqual(moveBoundary({ a: 0, b: 1 }, 'a', 4, 4), { a: 0.85, b: 1 });
  assert.deepEqual(moveBoundary({ a: 0, b: 0.08 }, 'b', -2, 0.08), { a: 0, b: 0.08 });
});

test('transport wraps source time without accumulating playback rate drift', () => {
  assert.equal(playPosition(2 + 4 * 0.75, 10, { a: 2, b: 4 }), 3);
  assert.equal(playPosition(4, 10, { a: 2, b: 4 }), 2);
  assert.equal(playPosition(12, 10), 10);
  assert.equal(clockText(59.999), '1:00.00');
});

test('beat analysis finds the synthetic click grid and returns no estimate for silence', () => {
  const rate = 8000;
  const signal = new Float32Array(rate * 10);
  for (let start = .13 * rate; start + 800 < signal.length; start += .5 * rate) {
    for (let i = 0; i < 800; i++) signal[start + i] = .6 * Math.sin(2 * Math.PI * 840 * i / rate) * Math.exp(-i / 86);
  }
  const result = analyseAudio(signal, rate);
  assert.equal(result.beats[0].bpm, 120);
  assert.ok(Math.abs(result.beats[0].offset - .13) <= .02);
  assert.ok(result.beats[0].confidence > .9);
  assert.deepEqual(analyseAudio(new Float32Array(rate * 3), rate), { beats: [], key: undefined });
});
