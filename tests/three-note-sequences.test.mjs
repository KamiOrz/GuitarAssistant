import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPitch } from '../src/music/pitch.ts';
import { standardTuning, pitchAtString } from '../src/music/guitar.ts';
import { createSequenceAudio } from '../src/music/sequence-audio.ts';
import {
  defaultMix, nextSequenceTick, sequenceGroups, sequenceNotes, sequenceOrders, sequenceShapes,
} from '../src/music/three-note-sequences.ts';

test('all five positions map the nine scale tones to physical guitar frets', () => {
  for (const [shape, { first, last, octave }] of Object.entries(sequenceShapes)) {
    const notes = sequenceNotes(shape);
    assert.deepEqual(notes.map((note) => formatPitch(note.pitch)),
      ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'D'].map((note, index) => note + (octave + Number(index >= 7))));
    for (const { string, fret, pitch } of notes) {
      assert.ok(fret >= first && fret <= last);
      assert.deepEqual(pitchAtString(standardTuning, string, fret, 0), pitch);
    }
  }
  const lastTwo = sequenceGroups('Sol', ['ACB']).slice(5).flatMap((group) => group.notes);
  assert.deepEqual(lastTwo.map((note) => formatPitch(note.pitch)), ['A3', 'C4', 'B3', 'B3', 'D4', 'C4']);
  assert.deepEqual([lastTwo[1].string, lastTwo[1].fret, lastTwo[1].high], [3, 5, true]);
});

test('fixed orders and repeated mixed orders build distinct three-note groups', () => {
  for (const order of sequenceOrders) {
    const groups = sequenceGroups('Sol', [order]);
    assert.equal(groups.length, 7);
    assert.deepEqual(groups[0].notes.map(({ degree }) => degree), [...order].map((letter) => 'ABC'.indexOf(letter) + 1));
  }
  const mixed = sequenceGroups('Sol', defaultMix);
  assert.deepEqual(mixed.slice(0, 4).map((group) => group.notes.map(({ degree }) => degree).join('')),
    ['132', '432', '354', '654']);
  assert.deepEqual(sequenceGroups('Mi', ['ACB', 'ACB', 'CBA']).map(({ order }) => order),
    ['ACB', 'ACB', 'CBA', 'ACB', 'ACB', 'CBA', 'ACB']);
});

test('count-in ends on the downbeat and group wrap preserves subdivision phase', () => {
  const range = { first: 5, last: 6, loop: true };
  for (const subdivision of [2, 3]) {
    let tick = { group: 5, note: 0, beat: -4, step: 0, at: 0, beatDuration: 1 };
    for (let beat = -4; beat < 0; beat++) {
      assert.deepEqual([tick.beat, tick.at, tick.step], [beat, beat + 4, 0]);
      tick = nextSequenceTick(tick, subdivision, 60, range);
    }
    for (let note = 0; note < 960; note++) {
      assert.equal(tick.group, 5 + Math.floor(note / 3) % 2);
      assert.equal(tick.note, note % 3);
      assert.equal(tick.step, note % subdivision);
      assert.ok(Math.abs(tick.at - (4 + note / subdivision)) < 1e-9);
      tick = nextSequenceTick(tick, subdivision, 60, range);
    }
  }
});

test('the audio clock synchronizes count-in, scheduled notes, tempo, and resume without a count-in', async (t) => {
  let context;
  let pump;
  let render;
  const scheduled = [];
  const visual = [];
  const gains = [];
  const params = () => ({
    value: 0,
    setValueAtTime() {},
    setTargetAtTime(value) { this.value = value; },
    linearRampToValueAtTime() {},
  });
  const mockGlobal = (name, value) => {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  };
  mockGlobal('setInterval', (fn) => { pump = fn; return 1; });
  mockGlobal('clearInterval', () => { pump = undefined; });
  mockGlobal('requestAnimationFrame', (fn) => { render = fn; return 2; });
  mockGlobal('cancelAnimationFrame', () => { render = undefined; });
  mockGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  mockGlobal('AudioContext', class {
    currentTime = 0;
    sampleRate = 48000;
    destination = {};
    constructor() { context = this; }
    async resume() {}
    async close() {}
    async decodeAudioData() { return { duration: 2, guitar: true }; }
    createGain() {
      const gain = params();
      gains.push(gain);
      return { connect() {}, disconnect() {}, gain };
    }
    createBuffer(_channels, frames) {
      const data = new Float32Array(frames);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      return {
        playbackRate: params(),
        connect() {}, disconnect() {},
        start(at) { this.at = at; scheduled.push(this); },
        stop(at) { if (at === undefined) this.cancelled = true; },
      };
    }
  });

  const plan = {
    groups: sequenceGroups('Sol', ['ACB']), range: { first: 5, last: 6, loop: true },
    group: 5, bpm: 60, subdivision: 2, demo: true, click: true,
  };
  const audio = createSequenceAudio('./', (tick) => visual.push(tick), assert.fail);
  await audio.start(plan);
  assert.ok(gains[0].value > 0 && gains[1].value > 0);
  const start = scheduled[0].at;
  function advanceTo(offset) {
    context.currentTime = start + offset;
    pump();
    render();
  }
  advanceTo(0.01);
  for (const offset of [1, 2, 3, 4]) {
    advanceTo(offset - 0.05);
    advanceTo(offset + 0.01);
  }
  assert.deepEqual(visual.map(({ beat }) => beat), [-4, -3, -2, -1, 0]);
  assert.equal(scheduled.filter(({ buffer }) => buffer.guitar).length, 1);

  advanceTo(4.45);
  advanceTo(4.51);
  assert.deepEqual([visual.at(-1).group, visual.at(-1).note], [5, 1]);
  audio.sounds(false, true);
  assert.equal(gains[0].value, 0);
  assert.ok(gains[1].value > 0);
  audio.sounds(true, false);
  assert.ok(gains[0].value > 0);
  assert.equal(gains[1].value, 0);
  audio.sounds(false, false);
  assert.equal(gains[0].value, 0);
  assert.equal(gains[1].value, 0);
  advanceTo(4.96);
  const old = scheduled.slice(-2);
  audio.setBpm(120);
  assert.ok(old.every(({ cancelled }) => cancelled));
  advanceTo(5.01);
  assert.equal(visual.at(-1).beatDuration, 0.5);
  const resume = audio.pause();
  assert.deepEqual(resume, { group: 6, note: 0, beat: 1, step: 1 });
  const resumed = context.currentTime + 0.045;
  await audio.start({ ...plan, bpm: 120 }, resume);
  context.currentTime = resumed + 0.01;
  render();
  assert.deepEqual([visual.at(-1).group, visual.at(-1).note, visual.at(-1).beat], [6, 0, 1]);
  audio.dispose();
});
