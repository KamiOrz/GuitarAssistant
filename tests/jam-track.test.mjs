import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jamBassNotes, jamChords, jamFrame, jamGrooves, jamKey, jamOffset, parseJamChords, randomJam } from '../src/music/jam-track.ts';
import { formatPitch, semitoneIndex } from '../src/music/pitch.ts';

test('locking individual parameters keeps them during randomization', () => {
  const before = { key: 1, style: 'pop', progression: 'pop', scale: 'majorPentatonic' };
  const after = randomJam(before, { key: true, progression: true }, () => 0);
  assert.equal(after.key, before.key);
  assert.equal(after.progression, before.progression);
  assert.notEqual(after.style, before.style);
  assert.notEqual(after.scale, before.scale);
});

test('new keys and groove timing start only at whole bar boundaries', () => {
  assert.equal(jamKey(0, 3, 4).major, 'C');
  assert.equal(jamKey(0, 4, 4).major, 'G');
  assert.equal(jamKey(0, 8, 4).major, 'D');
  assert.equal(jamKey(0, 1000, 0).major, 'C');
  for (const groove of Object.values(jamGrooves)) {
    assert.equal(jamOffset(groove.drums.kick[0], groove.swing), 0);
    assert.equal(jamOffset(groove.guitar[0], groove.swing), 0);
    assert.equal(jamOffset(groove.bass[0], groove.swing), 0);
  }
  assert.equal(jamOffset(2, true), 2 / 3);
});

test('custom backing preserves inversions during modulation and bass uses the slash pitch', () => {
  assert.deepEqual(jamChords('minor', 0, 0, []), ['Am', 'F', 'C', 'G']);
  assert.deepEqual(jamChords('pop', 2, 0, ['C/E', 'G']), ['D/F♯', 'A']);
  assert.equal(formatPitch(jamBassNotes('D/F♯', 'G', 'root')[0]), 'F♯1');
  assert.equal(semitoneIndex(jamBassNotes('B♯', 'G', 'root')[0]), 36);
});

test('locked key retains the tonic mode and the complete modulation cycle retains spelling', () => {
  const before = { key: -7, style: 'pop', progression: 'minor', scale: 'minorPentatonic' };
  assert.equal(randomJam(before, { key: true }, () => 0).progression, 'minor');
  assert.equal(jamKey(-7, 48, 4).major, 'C♭');
  assert.deepEqual(parseJamChords('C/E | G7(♭9,♯5) Am'), ['C/E', 'G7(♭9,♯5)', 'Am']);
  assert.equal(parseJamChords('C/E not-a-chord'), null);
  const plan = { key: 0, progression: 'pop', every: 2, custom: [] };
  assert.equal(jamFrame(plan, 1).symbol, 'G');
  assert.equal(jamFrame(plan, 2).symbol, 'G');
  assert.equal(jamFrame(plan, 3).symbol, 'D');
});

test('backing starts guitar, bass, and drums on one frame and stops queued sources', async (t) => {
  const { createJamAudio } = await import('../src/music/jam-audio.ts');
  const scheduled = [];
  const shown = [];
  let audio;
  let pump;
  let draw;
  const original = { AudioContext: globalThis.AudioContext, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  t.mock.method(globalThis, 'setInterval', (callback) => { pump = callback; return 1; });
  t.mock.method(globalThis, 'clearInterval', () => {});
  t.mock.method(globalThis, 'fetch', async (url) => ({ ok: true, arrayBuffer: async () => ({ kind: url.includes('bass-') ? 'bass' : 'guitar' }) }));
  globalThis.requestAnimationFrame = (callback) => { draw = callback; return 1; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.AudioContext = class {
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    constructor() { audio = this; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createBuffer(_channels, length, rate) { return { kind: 'drum', duration: length / rate, getChannelData: () => new Float32Array(length) }; }
    decodeAudioData(data) { return Promise.resolve({ ...data, duration: 2 }); }
    createGain() {
      return { connect() {}, disconnect() {}, gain: { setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} } };
    }
    createBufferSource() {
      return { playbackRate: {}, connect() {}, disconnect() {}, start(at) { this.at = at; scheduled.push(this); },
        stop(end) { if (end === undefined) this.cancel = true; } };
    }
  };
  const engine = createJamAudio('./', (position) => shown.push(position));
  const plan = { key: 0, progression: 'pop', every: 2, custom: [], bpm: 60, style: 'pop', drums: jamGrooves.pop.drums, guitar: 'strum', bass: 'root' };
  assert.equal(await engine.start(plan), true);
  const start = scheduled[0].at;
  const atStart = (time) => new Set(scheduled.filter(({ at }) => Math.abs(at - time) < 1e-8).map(({ buffer }) => buffer.kind));
  assert.deepEqual(atStart(start), new Set(['drum', 'guitar', 'bass']));
  audio.currentTime = start + 7.99;
  pump();
  assert.deepEqual(atStart(start + 8), new Set(['drum', 'guitar', 'bass']));
  audio.currentTime = start + 8.01;
  draw();
  assert.deepEqual(shown.at(-1), { bar: 2, step: 0 });
  engine.stop();
  assert.ok(scheduled.every((node) => node.cancel));
  assert.equal(shown.at(-1), null);
});
