import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampBpm, createTapTempo, nextBeat } from '../src/music/beat-clock.ts';
import { createMetronomeAudio } from '../src/music/metronome-audio.ts';

const initial = { bpm: 120, meter: 4, subdivision: 4, accent: true, voice: 'wood' };

test('tap tempo averages recent taps, resets after a gap, and respects the tempo range', () => {
  const tap = createTapTempo();
  assert.equal(tap(1000), undefined);
  assert.equal(tap(1505), undefined);
  assert.equal(tap(2000), 120);
  assert.equal(tap(2500), 120);
  assert.equal(tap(5100), undefined);
  assert.equal(tap(5200), undefined);
  assert.equal(tap(5300), undefined);
  assert.equal(clampBpm(12), 30);
  assert.equal(clampBpm(300), 240);
});

test('the clock applies tempo on a beat and meter on a downbeat over five simulated minutes', () => {
  let beat = nextBeat(initial, 0);
  for (let i = 0; i < 600; i++) {
    assert.equal(beat.at, i * 0.5);
    assert.equal(beat.index, i % 4);
    beat = nextBeat(initial, 0, beat);
  }
  const changed = { ...initial, bpm: 100, meter: 3, subdivision: 2 };
  beat = nextBeat(changed, 0, beat);
  assert.deepEqual([beat.at, beat.index, beat.meter, beat.duration, beat.subdivision], [300.5, 1, 4, 0.6, 2]);
  beat = nextBeat(changed, 0, nextBeat(changed, 0, nextBeat(changed, 0, beat)));
  assert.ok(Math.abs(beat.at - 302.3) < 1e-10);
  assert.equal(beat.index, 0);
  assert.equal(beat.meter, 3);
});

test('audio scheduling emits lighter subdivisions, replaces a queued beat and cancels on stop', async (t) => {
  const oldContext = globalThis.AudioContext;
  let context;
  let render;
  let pump;
  const positions = [];
  const sounds = [];
  t.mock.method(globalThis, 'setInterval', (callback) => { pump = callback; return 1; });
  t.mock.method(globalThis, 'clearInterval', () => { pump = undefined; });
  globalThis.requestAnimationFrame = (callback) => { render = callback; return 2; };
  globalThis.cancelAnimationFrame = () => { render = undefined; };
  t.after(() => {
    globalThis.AudioContext = oldContext;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  globalThis.AudioContext = class {
    currentTime = 0;
    sampleRate = 48000;
    destination = {};
    constructor() { context = this; }
    async resume() {}
    async close() {}
    createGain() { return { connect() {}, gain: { value: 0, setTargetAtTime() {} } }; }
    createBuffer(_channels, size) {
      const samples = new Float32Array(size);
      return { getChannelData: () => samples };
    }
    createBufferSource() {
      return {
        connect() {},
        disconnect() {},
        start(at) { this.at = at; sounds.push(this); },
        stop() { this.cancelled = true; },
      };
    }
  };

  const audio = createMetronomeAudio(initial, (position) => positions.push(position));
  await audio.start();
  const first = sounds[0].at;
  assert.deepEqual(sounds.map((sound) => Math.round((sound.at - first) * 1000)), [0, 125, 250, 375]);
  const peak = (sound) => Math.max(...sound.buffer.getChannelData().map(Math.abs));
  assert.ok(peak(sounds[0]) > 2 * peak(sounds[1]));
  context.currentTime = first + 0.14;
  render();
  assert.equal(positions.at(-1).step, 1);

  context.currentTime = first + 0.45;
  pump();
  const oldBeat = sounds.slice(4);
  audio.configure({ ...initial, voice: 'cowbell', bpm: 100, subdivision: 2 });
  assert.ok(oldBeat.every((sound) => sound.cancelled));
  const newBeat = sounds.slice(8);
  assert.deepEqual(newBeat.map((sound) => Math.round((sound.at - first) * 1000)), [500, 800]);
  assert.notDeepEqual(oldBeat[0].buffer.getChannelData(), newBeat[0].buffer.getChannelData());

  context.currentTime = first + 0.52;
  render();
  assert.equal(positions.at(-1).beat.index, 1);
  audio.stop();
  assert.ok(newBeat.every((sound) => sound.cancelled));
  assert.equal(positions.at(-1), null);
  assert.equal(pump, undefined);
  assert.equal(render, undefined);
  await audio.start();
  context.currentTime += 0.045;
  render();
  assert.equal(positions.at(-1).beat.index, 0);
  audio.dispose();
});
