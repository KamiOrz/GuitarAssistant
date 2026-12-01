import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankStrumBar, initialStrum, remapStrumBar, strumBeat, strumDivisions, strumStringOrder } from '../src/music/strum-pattern.ts';

test('strums keep physical string order and rests create no string events', () => {
  const d = [null, null, 'D3', 'A3', 'D4', 'F♯4'];
  assert.deepEqual(strumStringOrder(d, 'down'), ['D3', 'A3', 'D4', 'F♯4']);
  assert.deepEqual(strumStringOrder(d, 'up'), ['F♯4', 'D4', 'A3', 'D3']);
  assert.deepEqual(strumStringOrder(d, 'rest'), []);
  assert.deepEqual(strumStringOrder(d, 'mute'), ['D3', 'A3', 'D4', 'F♯4']);
});

test('subdivision offsets distinguish straight, triplet, and swing; remapping keeps the accented event', () => {
  assert.deepEqual(strumDivisions.eighth, [0, 1 / 2]);
  assert.deepEqual(strumDivisions.triplet, [0, 1 / 3, 2 / 3]);
  assert.deepEqual(strumDivisions.swing, [0, 2 / 3]);
  const source = initialStrum();
  const quarter = remapStrumBar(source, 'eighth', 'quarter', 4);
  assert.deepEqual(quarter[2], { stroke: 'up', accent: true });
  assert.equal(remapStrumBar(source, 'eighth', 'sixteenth', 3).length, 12);
});

test('selected two-bar loop uses the same position across 1000 cycles and count-in only occurs once', () => {
  const bars = [initialStrum(), blankStrumBar(4, 'eighth'), initialStrum()];
  for (let pulse = 0; pulse <= 8004; pulse++) {
    const state = strumBeat(bars, 4, pulse, 4, 1, 2);
    const elapsed = Math.max(0, pulse - 4);
    assert.equal(state.count, pulse < 4 ? pulse + 1 : null);
    assert.equal(state.bar, 1 + Math.floor(elapsed / 4) % 2);
    assert.equal(state.beat, elapsed % 4);
    assert.equal(state.round, 1 + Math.floor(elapsed / 8));
  }
});

test('audio schedules no rest sources, shortens the muted attack, and cancels queued sound on stop', async (t) => {
  const { createStrumAudio } = await import('../src/music/strum-audio.ts');
  const { parsePitch } = await import('../src/music/pitch.ts');
  const starts = [];
  const filtered = [];
  const updates = [];
  let tick;
  let draw;
  let audio;
  const gain = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  t.mock.method(globalThis, 'setInterval', (fn) => { tick = fn; return 1; });
  t.mock.method(globalThis, 'clearInterval', () => {});
  const globals = { AudioContext: globalThis.AudioContext, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  t.after(() => {
    for (const [key, original] of Object.entries(globals)) {
      if (original === undefined) delete globalThis[key];
      else globalThis[key] = original;
    }
  });
  globalThis.requestAnimationFrame = (fn) => { draw = fn; return 1; };
  globalThis.cancelAnimationFrame = () => {};
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  globalThis.AudioContext = class {
    currentTime = 0;
    sampleRate = 48000;
    destination = {};
    constructor() { audio = this; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() { return { gain: gain(), connect() {}, disconnect() {} }; }
    createBiquadFilter() { const filter = { frequency: {}, connect() {}, disconnect() {} }; filtered.push(filter); return filter; }
    createBuffer() { return { duration: 0.035, getChannelData: () => new Float32Array(1680) }; }
    decodeAudioData() { return Promise.resolve({ duration: 2, kind: 'guitar' }); }
    createBufferSource() {
      return { playbackRate: {}, connect() {}, disconnect() {}, start(at) { this.at = at; starts.push(this); },
        stop(end) { if (end === undefined) this.cancelled = true; else this.end = end; } };
    }
  };
  const engine = createStrumAudio('./', (value) => updates.push(value));
  const bar = [{ stroke: 'down', accent: true }, { stroke: 'rest', accent: false }, { stroke: 'mute', accent: false }, { stroke: 'up', accent: false }];
  assert.equal(await engine.start({ bars: [bar], division: 'swing', strings: [null, parsePitch('D3'), parsePitch('G3')], meter: 2, bpm: 60, countIn: 0, first: 0, last: 0 }), true);
  const first = starts[0].at;
  audio.currentTime = first + 2 / 3 - 0.05;
  tick();
  assert.equal(starts.filter((source) => source.buffer.kind === 'guitar').length, 2);
  audio.currentTime = first + 2 / 3 + 0.005;
  draw();
  assert.equal(updates.at(-1).step, 1);
  audio.currentTime = first + 0.96;
  tick();
  const muted = starts.filter((source) => source.buffer.kind === 'guitar').slice(2);
  assert.equal(muted.length, 2);
  assert.ok(muted.every((source) => Math.abs(source.end - source.at - 0.045) < 1e-10));
  assert.deepEqual(filtered.map(({ type }) => type), ['highpass', 'highpass']);
  engine.stop();
  assert.ok(starts.every((source) => source.cancelled));
});
