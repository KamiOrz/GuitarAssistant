import assert from 'node:assert/strict';
import test from 'node:test';
import { calibrationTone, comparisonTimeline, firstAttack, measuredDelay, releaseInput, trackStart } from '../src/music/recording.ts';
import { encodePcmWav } from '../src/music/wav.ts';

test('comparison aligns negative and positive offsets on one playback timeline', () => {
  assert.deepEqual(comparisonTimeline(5, 3, -0.25), { origin: -0.25, duration: 5.25, reference: 0.25, take: 0 });
  assert.deepEqual(comparisonTimeline(5, 6, 0.75), { origin: 0, duration: 6.75, reference: 0, take: 0.75 });
  assert.deepEqual(trackStart(0.5, 0.75, 6), { delay: 0.25, offset: 0 });
  assert.deepEqual(trackStart(1.25, 0.75, 6), { delay: 0, offset: 0.5 });
  assert.equal(trackStart(6.75, 0.75, 6), null);
});

test('detects a sustained attack and measures an attenuated loopback chirp', () => {
  const rate = 24000;
  const signal = new Float32Array(rate * 2);
  const tone = calibrationTone(rate);
  signal.set(tone.map(value => value * 0.2), rate * 0.645);
  assert.ok(Math.abs(firstAttack(signal, rate) - 0.65) < 0.015);
  assert.equal(measuredDelay(signal, tone, rate, rate * 0.5), 145);
  assert.equal(measuredDelay(new Float32Array(rate * 2), tone, rate, rate * 0.5), undefined);
  assert.equal(firstAttack(new Float32Array(rate), rate), undefined);
});

test('WAV preserves stereo frame order and release stops every input track', () => {
  const file = new DataView(encodePcmWav([Float32Array.of(1, .5), Float32Array.of(-1, -.5)], 44100));
  assert.equal(file.getUint16(22, true), 2);
  assert.deepEqual([44, 46, 48, 50].map(offset => file.getInt16(offset, true)), [32767, -32768, 16384, -16384]);
  let stopped = 0;
  releaseInput({ getTracks: () => Array.from({ length: 2 }, () => ({ stop: () => stopped++ })) });
  assert.equal(stopped, 2);
});
