import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advancedTechniques, fundamentalTechniques, techniquePhrase } from '../src/music/technique-practice.ts';
import { formatPitch, semitoneIndex } from '../src/music/pitch.ts';

test('original phrases use physical string and fret coordinates with correct slide and bend endpoints', () => {
  const [from, to] = techniquePhrase('slide');
  assert.deepEqual([from.string, from.fret, to.string, to.fret], [3, 5, 3, 7]);
  assert.equal(formatPitch(from.pitch), 'C4');
  assert.equal(formatPitch(from.target), formatPitch(to.pitch));
  assert.equal(from.glideSemitones, 2);
  const [bend, bent] = techniquePhrase('bend');
  assert.equal(bend.fret, bent.fret);
  assert.equal(formatPitch(bend.target), 'A4');
  assert.equal(formatPitch(bent.pitch), formatPitch(bend.target));
  for (const name of [...fundamentalTechniques, ...advancedTechniques]) {
    assert.ok(techniquePhrase(name).every((note) => note.string >= 1 && note.string <= 6 && note.fret >= 0 && note.fret <= 20));
  }
});

test('legato directions and natural harmonic sounding pitches match the technique', () => {
  const [start, hammer, pull] = techniquePhrase('legato');
  assert.equal(hammer.action, 'hammer');
  assert.equal(pull.action, 'pull');
  assert.equal(start.string, hammer.string);
  assert.equal(hammer.string, pull.string);
  assert.ok(semitoneIndex(hammer.pitch) > semitoneIndex(pull.pitch));
  const harmonics = techniquePhrase('harmonics');
  assert.equal(formatPitch(harmonics[0].pitch), 'E3');
  assert.equal(formatPitch(harmonics[2].pitch), 'D5');
});

test('slide modulation reaches its target on the same time axis as TAB at slow speed', async (t) => {
  const { createRouteAudio } = await import('../src/music/route-audio.ts');
  let audio;
  let pump;
  let draw;
  const sources = [];
  const shown = [];
  const original = { AudioContext: globalThis.AudioContext, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const param = () => ({ setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => ({}) }));
  t.mock.method(globalThis, 'setInterval', (fn) => { pump = fn; return 1; });
  t.mock.method(globalThis, 'clearInterval', () => {});
  globalThis.requestAnimationFrame = (fn) => { draw = fn; return 1; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.AudioContext = class {
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    constructor() { audio = this; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createBuffer() { return { duration: 0.035, getChannelData: () => new Float32Array(300) }; }
    decodeAudioData() { return Promise.resolve({ duration: 3 }); }
    createGain() { return { gain: param(), connect() {}, disconnect() {} }; }
    createBufferSource() {
      const playbackRate = { ...param(), exponentialRampToValueAtTime(rate, at) { this.ramp = [rate, at]; } };
      return { playbackRate, connect() {}, disconnect() {}, start(at) { this.at = at; sources.push(this); },
        stop(end) { if (end === undefined) this.cancelled = true; } };
    }
  };
  const route = createRouteAudio('./', (step) => shown.push(step));
  const notes = techniquePhrase('slide').slice(0, 2);
  await route.start(notes.map(({ pitch }) => pitch), { bpm: 40, subdivision: 2, loop: true,
    articulations: notes.map(({ glideSemitones }) => ({ glideSemitones })) });
  const { at, playbackRate } = sources[0];
  assert.ok(Math.abs(playbackRate.ramp[1] - at - 0.75) < 1e-8);
  assert.ok(Math.abs(playbackRate.ramp[0] / playbackRate.value - 2 ** (2 / 12)) < 1e-8);
  audio.currentTime = at + 0.67;
  pump();
  audio.currentTime = at + 0.76;
  draw();
  assert.equal(shown.at(-1), 1);
  route.stop();
  assert.ok(sources.every(({ cancelled }) => cancelled));
});
