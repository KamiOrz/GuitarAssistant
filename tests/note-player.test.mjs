import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fretboardNotes, tuningsFor } from '../src/music/fretboard.ts';
import { createNotePlayer } from '../src/music/note-player.ts';
import { parsePitch } from '../src/music/pitch.ts';

function pitchAt(instrument, tuning, string, fret, capo = 0) {
  return fretboardNotes(tuningsFor(instrument)[tuning], 12, capo)
    .find((note) => note.string === string && note.fret === fret).pitch;
}

test('note previews choose the current instrument, preserve pitch and cancel stale notes', async (t) => {
  const sources = [];
  const loaded = [];
  let resume;
  let closed = false;
  t.mock.method(globalThis, 'fetch', async (url) => {
    loaded.push(url);
    return { ok: true, arrayBuffer: async () => url };
  });
  const originalContext = globalThis.AudioContext;
  globalThis.AudioContext = class {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    resume() {
      this.ready ??= new Promise((resolve) => {
        resume = () => {
          this.state = 'running';
          resolve();
        };
      });
      return this.ready;
    }
    async decodeAudioData(url) { return { url, duration: 1.65 }; }
    createBufferSource() {
      const note = { stops: [] };
      sources.push(note);
      const source = {
        set buffer(buffer) { note.url = buffer.url; },
        playbackRate: { setValueAtTime: (rate) => { note.rate = rate; } },
        connect() {}, disconnect() {}, start(at) { note.start = at; },
        stop: (at) => note.stops.push(at),
      };
      note.finish = () => source.onended?.();
      return source;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {}, linearRampToValueAtTime() {},
          cancelScheduledValues() {}, setTargetAtTime() {},
        },
        connect() {}, disconnect() {},
      };
    }
    async close() { closed = true; }
  };
  t.after(() => { globalThis.AudioContext = originalContext; });

  const player = createNotePlayer('../');
  const early = player.play(pitchAt('acoustic', 'standard', 6, 5), 'acoustic');
  const latest = player.play(pitchAt('acoustic', 'dropD', 6, 5), 'acoustic');
  resume();
  await Promise.all([early, latest]);
  assert.equal(sources.length, 1);
  assert.deepEqual(loaded, ['../fretboard-audio/acoustic-A2.mp3']);
  assert.ok(Math.abs(sources[0].rate * 110 - 97.9989) < 0.001);

  await player.play(pitchAt('acoustic', 'standard', 5, 2, 2), 'acoustic');
  assert.ok(Math.abs(sources[1].rate * 110 - 123.4708) < 0.001);
  assert.deepEqual(sources[0].stops, [1.45, 0.02]);

  const g4 = parsePitch('G4');
  await player.play(g4, 'acoustic');
  await player.play(g4, 'electric');
  await player.play(g4, 'ukulele');
  assert.deepEqual(sources.slice(2, 5).map(({ url, rate }) => [url, rate]), [
    ['../fretboard-audio/acoustic-G4.mp3', 1],
    ['../fretboard-audio/electric-G4.mp3', 1],
    ['../fretboard-audio/ukulele-G4.mp3', 1],
  ]);

  await player.play(pitchAt('bass', 'bassStandard', 4, 0), 'bass');
  assert.equal(sources[5].url, '../fretboard-audio/bass-B1.mp3');
  assert.ok(Math.abs(sources[5].rate * 61.7354 - 41.2034) < 0.001);
  await player.play(parsePitch('E6'), 'electric');
  assert.equal(sources[6].url, '../fretboard-audio/electric-Cs6.mp3');
  assert.ok(Math.abs(sources[6].rate * 1108.7305 - 1318.5102) < 0.001);
  player.dispose();
  assert.equal(sources[6].stops.at(-1), 0.02);
  assert.ok(closed);

  const reference = createNotePlayer('../', { tuningReference: true });
  let completions = 0;
  const lowE = reference.play(parsePitch('E2'), 'acoustic', () => { completions++; });
  resume();
  await lowE;
  assert.ok(Math.abs(sources[7].rate - 2 ** (-8 / 1200)) < 0.00001);
  await reference.play(parsePitch('A2'), 'electric', () => { completions++; });
  assert.equal(sources[8].url, '../fretboard-audio/electric-F2.mp3');
  assert.ok(Math.abs(sources[8].rate - 2 ** (4 / 12)) < 0.00001);
  sources[7].finish();
  assert.equal(completions, 0);
  sources[8].finish();
  assert.equal(completions, 1);
  reference.dispose();

  const chord = createNotePlayer('../');
  const notes = ['C3', 'E3', 'G3'].map(parsePitch);
  const strum = chord.playNotes(notes, 'acoustic', 0.023);
  resume();
  await strum;
  assert.deepEqual(sources.slice(9).map((source) => source.start), [0, 0.023, 0.046]);
  chord.stop();
  assert.deepEqual(sources.slice(9).map((source) => source.stops.at(-1)), [0.02, 0, 0]);
  chord.dispose();
});
