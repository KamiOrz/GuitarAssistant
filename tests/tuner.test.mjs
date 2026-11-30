import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standardTuning } from '../src/music/guitar.ts';
import { pitchFrequency } from '../src/music/pitch.ts';
import { centsBetween, createPitchDetector, createTuningTracker } from '../src/music/tuner.ts';
import { createTunerInput } from '../src/music/tuner-input.ts';

const frameSize = 4096;
function tone(frequency, sampleRate, amplitude = 0.23, harmonic = 0, phase = 0) {
  return Float32Array.from({ length: frameSize }, (_, index) => {
    const angle = 2 * Math.PI * frequency * index / sampleRate + phase;
    return amplitude * Math.sin(angle) + harmonic * Math.sin(2 * angle);
  });
}
const estimateTone = (frequency) => ({ kind: 'tone', frequency });

test('detects all six strings and identifies positive and negative cents', () => {
  for (const sampleRate of [44100, 48000]) {
    const detect = createPitchDetector(sampleRate, frameSize);
    for (const pitch of standardTuning) {
      const target = pitchFrequency(pitch);
      for (const deviation of [-23, 0, 23]) {
        const actual = target * 2 ** (deviation / 1200);
        const tracker = createTuningTracker();
        for (let phase = 0; phase < 5; phase++) {
          const note = detect(tone(actual, sampleRate, 0.22, 0.11, phase));
          assert.equal(note.kind, 'tone');
          assert.ok(Math.abs(centsBetween(note.frequency, actual)) <= 5, String(note.frequency));
          const reading = tracker.track(note, target, phase * 60);
          if (phase === 4) assert.equal(reading.kind, deviation < 0 ? 'flat' : deviation > 0 ? 'sharp' : 'tuned');
        }
      }
    }
  }
});

test('weak base and stronger harmonic still detect E2, but a true E3 is out of range', () => {
  const sampleRate = 48000;
  const detect = createPitchDetector(sampleRate, frameSize);
  const target = pitchFrequency(standardTuning[0]);
  const estimate = detect(tone(target, sampleRate, 0.04, 0.4));
  assert.equal(estimate.kind, 'tone');
  assert.ok(Math.abs(centsBetween(estimate.frequency, target)) < 5);

  const tracker = createTuningTracker();
  let result;
  for (let phase = 0; phase < 5; phase++) {
    result = tracker.track(detect(tone(target * 2, sampleRate, 0.22, 0, phase)), target, phase * 60);
  }
  assert.equal(result.kind, 'wrongPitch');
  assert.ok(Math.abs(result.cents - 1200) < 5);
});

test('silence, weak input, noise and two strings do not produce a fresh reading', () => {
  const sampleRate = 48000;
  const detect = createPitchDetector(sampleRate, frameSize);
  const tracker = createTuningTracker();
  assert.equal(detect(new Float32Array(frameSize)).kind, 'quiet');
  assert.equal(detect(tone(110, sampleRate, 0.0008)).kind, 'weak');
  let seed = 123;
  const noise = Float32Array.from({ length: frameSize }, () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return 0.2 * (seed / 4294967296 - 0.5);
  });
  assert.equal(detect(noise).kind, 'unclear');
  const two = tone(110, sampleRate);
  const e = tone(82.406889, sampleRate);
  two.forEach((value, index) => { two[index] = value + e[index]; });
  assert.equal(detect(two).kind, 'unclear');
  assert.equal(tracker.track(estimateTone(110), 110, 0).kind, 'settling');
  tracker.reset();
  assert.equal(tracker.track(estimateTone(82.406889), 82.406889, 60).kind, 'settling');
});

test('quiet rooms allow a softly played low E while persistent background raises the gate', () => {
  for (const sampleRate of [44100, 48000]) {
    const detect = createPitchDetector(sampleRate, frameSize);
    const target = pitchFrequency(standardTuning[0]);
    const softE = tone(target, sampleRate, 0.0024, 0.0011);
    const initial = detect(softE);
    assert.equal(initial.kind, 'tone');
    assert.ok(Math.abs(centsBetween(initial.frequency, target)) < 5);

    for (const hum of [50, 60]) assert.notEqual(detect(tone(hum, sampleRate, 0.014)).kind, 'tone');
    let seed = 123;
    for (let i = 0; i < 18; i++) {
      const noise = Float32Array.from({ length: frameSize }, () => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return 0.014 * (seed / 4294967296 - 0.5);
      });
      assert.notEqual(detect(noise).kind, 'tone');
    }
    assert.equal(detect(softE).kind, 'weak');
    assert.equal(detect(tone(target, sampleRate, 0.014, 0.006)).kind, 'tone');
    for (let i = 0; i < 18; i++) detect(new Float32Array(frameSize));
    assert.equal(detect(softE).kind, 'tone');
  }
});

test('short drops recover immediately and extended silence holds the last result for 2.5 seconds', () => {
  const tracker = createTuningTracker();
  const target = 110;
  const tone = estimateTone(target);
  for (const now of [0, 60, 120]) assert.equal(tracker.track(tone, target, now).kind, 'settling');
  const locked = tracker.track(tone, target, 180);
  assert.equal(locked.kind, 'tuned');
  assert.deepEqual(tracker.track({ kind: 'weak' }, target, 235), { ...locked, held: true });
  assert.deepEqual(tracker.track({ kind: 'unclear' }, target, 272), { ...locked, held: true });
  assert.deepEqual(tracker.track(tone, target, 311), locked);
  assert.deepEqual(tracker.track({ kind: 'quiet' }, target, 430), { ...locked, held: true });
  assert.deepEqual(tracker.track({ kind: 'quiet' }, target, 490), { ...locked, held: true });
  assert.deepEqual(tracker.track({ kind: 'weak' }, target, 2810), { ...locked, held: true });
  assert.deepEqual(tracker.track({ kind: 'unclear' }, target, 2811), { kind: 'quiet' });
  assert.deepEqual(tracker.track(tone, target, 2871), { kind: 'settling' });
});

test('a fresh note replaces a held reading after lock and reset clears it immediately', () => {
  const tracker = createTuningTracker();
  const target = 110;
  for (const now of [0, 60, 120, 180]) tracker.track(estimateTone(target), target, now);
  const sharp = estimateTone(target * 2 ** (25 / 1200));
  for (const now of [720, 780, 840]) assert.equal(tracker.track(sharp, target, now).held, true);
  assert.equal(tracker.track(sharp, target, 900).kind, 'sharp');
  tracker.reset();
  assert.deepEqual(tracker.track({ kind: 'weak' }, target, 960), { kind: 'quiet' });
});

test('a single octave spike is held while a sustained octave or tuning change replaces the old reading', () => {
  const tracker = createTuningTracker();
  const target = 82.406889;
  const base = estimateTone(target);
  const octave = estimateTone(target * 2);
  for (const now of [0, 60, 120, 180]) tracker.track(base, target, now);

  assert.equal(tracker.track(octave, target, 240).held, true);
  assert.equal(tracker.track(base, target, 300).held, undefined);
  const sharp = estimateTone(target * 2 ** (25 / 1200));
  assert.equal(tracker.track(sharp, target, 360).held, true);
  const adjusted = tracker.track(sharp, target, 420);
  assert.equal(adjusted.kind, 'sharp');
  assert.ok(Math.abs(adjusted.cents - 25) < 0.001);
  assert.equal(tracker.track(octave, target, 480).held, true);
  const high = tracker.track(octave, target, 540);
  assert.equal(high.kind, 'wrongPitch');
  assert.ok(Math.abs(high.cents - 1200) < 0.001);

  tracker.reset();
  assert.deepEqual(tracker.track({ kind: 'weak' }, 329.63, 600), { kind: 'quiet' });
});

test('in-tune status holds through small drift and releases when correction is needed', () => {
  for (const direction of [-1, 1]) {
    const tracker = createTuningTracker();
    const target = 110;
    let now = 0;
    function play(cents) {
      const note = estimateTone(target * 2 ** (direction * cents / 1200));
      let reading;
      for (let frame = 0; frame < 4; frame++, now += 60) reading = tracker.track(note, target, now);
      return reading;
    }
    const off = direction < 0 ? 'flat' : 'sharp';
    assert.equal(play(9).kind, off);
    assert.equal(play(6.5).kind, 'tuned');
    const drift = play(9);
    assert.equal(drift.kind, 'tuned');
    assert.ok(Math.abs(drift.cents - direction * 9) < 0.001);
    assert.equal(play(11).kind, off);
    assert.equal(play(9).kind, off);
    assert.equal(play(6.5).kind, 'tuned');
    tracker.reset();
    assert.equal(play(9).kind, off);
  }
});

test('stale or discontinuous samples cannot establish a reading', () => {
  const tracker = createTuningTracker();
  const tone = estimateTone(110);
  for (const now of [0, 60, 120, 340, 400, 460]) {
    assert.equal(tracker.track(tone, 110, now).kind, 'settling');
  }
  assert.equal(tracker.track(tone, 110, 520).kind, 'tuned');
  assert.equal(tracker.track({ kind: 'weak' }, 110, 750).held, true);
});

test('harmonic-rich G4 does not report an absent G3 subharmonic', () => {
  const sampleRate = 48000;
  const detect = createPitchDetector(sampleRate, frameSize);
  const target = 391.995436;
  const frame = Float32Array.from({ length: frameSize }, (_, index) => {
    const angle = 2 * Math.PI * target * index / sampleRate;
    return (0.12 * Math.sin(angle) + 0.4 * Math.sin(2 * angle) + 0.22 * Math.sin(3 * angle))
      * Math.exp(-index / frameSize);
  });
  const estimate = detect(frame);
  assert.equal(estimate.kind, 'tone');
  assert.ok(Math.abs(centsBetween(estimate.frequency, target)) < 5);
});

test('stopping during a microphone permission request releases a late stream', async (t) => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalContext = globalThis.AudioContext;
  let grant;
  let stops = 0;
  let closes = 0;
  const states = [];
  const stream = { getTracks: () => [{ stop: () => { stops++; } }] };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { mediaDevices: { getUserMedia: () => new Promise((resolve) => { grant = resolve; }) } },
  });
  globalThis.AudioContext = class {
    async resume() {}
    async close() { closes++; }
  };
  t.after(() => {
    Object.defineProperty(globalThis, 'navigator', originalNavigator);
    globalThis.AudioContext = originalContext;
  });

  const input = createTunerInput((state) => states.push(state), () => assert.fail('Stopped input returned a pitch'));
  const starting = input.start();
  input.stop();
  grant(stream);
  await starting;
  assert.deepEqual(states, ['requesting', 'off']);
  assert.equal(stops, 1);
  assert.equal(closes, 1);
});
