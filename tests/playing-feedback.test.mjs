import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOnsetTracker, feedbackPhrase, gradePerformance } from '../src/music/playing-feedback.ts';
import { formatPitch, parsePitch, pitchFrequency } from '../src/music/pitch.ts';
import { createPitchDetector } from '../src/music/tuner.ts';
import { createTunerInput } from '../src/music/tuner-input.ts';

const frame = (partials) => Float32Array.from({ length: 4096 }, (_, i) =>
  partials.reduce((sum, [frequency, amplitude]) => sum + amplitude * Math.sin(2 * Math.PI * frequency * i / 48000), 0));

test('conservative single-note analysis retains harmonics and declines unclear simultaneous tones', () => {
  const detect = createPitchDetector(48000, 4096, true);
  const single = detect(frame([[110, 0.03], [220, 0.02], [330, 0.01]]));
  assert.equal(single.kind, 'tone');
  assert.ok(Math.abs(single.frequency - 110) < 1);
  for (const mix of [[[110, 0.02], [165, 0.03]], [[110, 0.03], [146.83, 0.03]], [[110, 0.03], [139, 0.03]]]) {
    assert.notEqual(detect(frame(mix)).kind, 'tone');
  }
  assert.notEqual(detect(frame([[110, 0.0002]])).kind, 'tone');
  let seed = 4579;
  const noise = Float32Array.from({ length: 4096 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 0xffffffff - 0.5) * 0.08;
  });
  assert.notEqual(detect(noise).kind, 'tone');
});

test('requires two stable frames and reports one pitch onset before release', () => {
  const detect = createOnsetTracker();
  const a = { kind: 'tone', frequency: 110 };
  assert.equal(detect(a, 20), undefined);
  assert.deepEqual(detect(a, 80), { at: 20, frequency: 110 });
  assert.equal(detect(a, 150), undefined);
  assert.equal(detect({ kind: 'weak' }, 210), undefined);
  assert.equal(detect({ kind: 'quiet' }, 270), undefined);
  assert.equal(detect(a, 330), undefined);
  assert.deepEqual(detect(a, 390), { at: 330, frequency: 110 });
});

test('scores timing and octave independently and leaves absent events unknown', () => {
  const notes = feedbackPhrase('open').map(({ pitch }) => pitch);
  assert.deepEqual(notes.map(formatPitch), ['C3', 'D3', 'E3', 'G3']);
  const detections = [{ at: 20, frequency: pitchFrequency(parsePitch('C3')) }, { at: 690, frequency: pitchFrequency(parsePitch('D4')) }];
  const play = gradePerformance(notes, detections, 600, 'play', 45);
  assert.deepEqual(play.map(({ kind }) => kind), ['accurate', 'different', 'unknown', 'unknown']);
  assert.equal(play[0].offset, -25);
  assert.equal(play[1].offset, 45);
  assert.equal(play[1].cents, 1200);
  const sing = gradePerformance(notes, detections, 600, 'sing', 45);
  assert.equal(sing[1].kind, 'accurate');
  assert.equal(sing[1].cents, 0);
});

test('strict microphone session releases its input, graph and timer on stop and dispose', async (t) => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevAudio = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  let tracksStopped = 0, disconnected = 0, closed = 0;
  const signal = frame([[110, 0.03], [220, 0.013]]);
  class FakeContext {
    sampleRate = 48000;
    resume() { return Promise.resolve(); }
    close() { closed++; return Promise.resolve(); }
    createMediaStreamSource() { return { connect(node) { return node; }, disconnect() { disconnected++; } }; }
    createBiquadFilter() { return { frequency: {}, Q: {}, connect(node) { return node; } }; }
    createAnalyser() { return { getFloatTimeDomainData(target) { target.set(signal); } }; }
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: FakeContext });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
    async getUserMedia() {
      const track = { readyState: 'live', addEventListener() {}, stop() { tracksStopped++; } };
      return { getTracks: () => [track], getAudioTracks: () => [track] };
    },
  } } });
  t.after(() => {
    if (prev) Object.defineProperty(globalThis, 'navigator', prev); else delete globalThis.navigator;
    if (prevAudio) Object.defineProperty(globalThis, 'AudioContext', prevAudio); else delete globalThis.AudioContext;
  });
  const statuses = [];
  let pitch;
  const input = createTunerInput((state) => statuses.push(state), (next) => { pitch = next; }, true);
  t.after(() => input.dispose());
  await input.start();
  await new Promise((resolve) => setTimeout(resolve, 105));
  assert.equal(pitch?.kind, 'tone');
  input.stop();
  assert.deepEqual(statuses, ['requesting', 'listening', 'off']);
  await input.start();
  input.dispose();
  assert.equal(tracksStopped, 2);
  assert.equal(disconnected, 2);
  assert.equal(closed, 2);
});
