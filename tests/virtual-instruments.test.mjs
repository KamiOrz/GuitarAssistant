import assert from 'node:assert/strict';
import test from 'node:test';
import { fretBounds, fretPoint, guitarScenes, nearestString, viewBounds } from '../src/music/guitar-stage.ts';
import { fretInlayCount, tuningsFor } from '../src/music/fretboard.ts';
import { formatPitch, pitchFrequency } from '../src/music/pitch.ts';
import { defaultTuning, instrumentShape, malletOctaves, midiPitch, notePads, shapeNames, stringVoices, sweptStrings } from '../src/music/virtual-instruments.ts';

function notes(instrument, shape, order, capo = 0, tuning = defaultTuning(instrument)) {
  return stringVoices(tuningsFor(instrument)[tuning], instrumentShape(instrument, shape, tuning, capo), order, capo).map(voice => formatPitch(voice.pitch));
}

test('strum respects muted strings, crossing order, physical fret choices and capo', () => {
  assert.deepEqual(sweptStrings(null, 6), [6]);
  assert.deepEqual(sweptStrings(6, 1), [5, 4, 3, 2, 1]);
  assert.deepEqual(sweptStrings(1, 4), [2, 3, 4]);
  assert.deepEqual(sweptStrings(3, 3), []);
  const down = [6, 5, 4, 3, 2, 1];
  assert.deepEqual(notes('acoustic', 'C', down), ['C3', 'E3', 'G3', 'C4', 'E4']);
  assert.deepEqual(notes('acoustic', 'C', [...down].reverse()), ['E4', 'C4', 'G3', 'E3', 'C3']);
  assert.deepEqual(notes('acoustic', 'open', [6], 0, 'dropD'), ['D2']);
  assert.deepEqual(notes('acoustic', 'G', down, 0, 'dropD'), notes('acoustic', 'G', down));
  assert.deepEqual(notes('acoustic', 'open', [5], 2), ['B2']);
  const [voice] = stringVoices(tuningsFor('electric').standard, [0, 0, 0, 0, 0, 24], [1], 0);
  assert.equal(formatPitch(voice.pitch), 'E6');
  const electric24 = guitarScenes.electric.at(-1);
  assert.equal(electric24.frets.length, 24);
  assert.equal(fretInlayCount('electric', electric24.frets.length, 24), 2);
});

test('tenor ukulele and bass preserve physical string order and open sounding pitches', () => {
  assert.deepEqual(notes('ukulele', 'open', [4, 3, 2, 1], 0, 'highG'), ['G4', 'C4', 'E4', 'A4']);
  assert.deepEqual(notes('ukulele', 'C', [4, 3, 2, 1], 0, 'lowG'), ['G3', 'C4', 'E4', 'C5']);
  assert.deepEqual(notes('bass', 'open', [4, 3, 2, 1]), ['E1', 'A1', 'D2', 'G2']);
  assert.deepEqual(shapeNames('bass'), ['open']);
});

test('bowed notes and both mallet instruments use bounded sounding octaves', () => {
  assert.deepEqual([0, 1, 2, 3].map(string => formatPitch(notePads('violin', string)[0])), ['G3', 'D4', 'A4', 'E5']);
  assert.equal(formatPitch(notePads('violin', 3)[12]), 'E6');
  assert.deepEqual(malletOctaves('glockenspiel'), [5, 6, 7]);
  assert.deepEqual(malletOctaves('xylophone'), [4, 5, 6, 7]);
  assert.equal(notePads('glockenspiel', 5)[6], null);
  assert.equal(formatPitch(notePads('glockenspiel', 5)[7]), 'G5');
  assert.equal(formatPitch(notePads('xylophone', 4)[7]), 'G4');
  assert.equal(formatPitch(notePads('xylophone', 7)[12]), 'C8');
  assert.equal(pitchFrequency(notePads('glockenspiel', 6)[0]), pitchFrequency(midiPitch(84)));
  assert.equal(pitchFrequency(notePads('xylophone', 6)[0]), pitchFrequency(midiPitch(84)));
});

test('photographic geometry preserves the actual fret count, string order and playable zoom', () => {
  assert.deepEqual(guitarScenes.acoustic.map(scene => scene.frets.length), [20, 19]);
  assert.deepEqual(guitarScenes.electric.map(scene => scene.frets.length), [22, 22, 24]);
  assert.equal(guitarScenes.bass[0].frets.length, 20);
  assert.equal(guitarScenes.ukulele[0].frets.length, 19);
  for (const [instrument, models] of Object.entries(guitarScenes)) {
    const count = tuningsFor(instrument)[defaultTuning(instrument)].length;
    for (const scene of models) {
      const last = scene.frets.length;
      assert.ok(scene.frets[last - 1] < scene.pick[0]);
      assert.ok(scene.pick[1] < scene.saddle[0]);
      for (let fret = 0; fret <= last; fret++) {
        const [low, high] = fretBounds(scene, fret);
        assert.ok(high > low, `${scene.id} fret ${fret}`);
        for (const string of [1, count]) {
          const point = fretPoint(scene, { fret, string }, count);
          assert.ok(point[0] > low && point[0] < high);
          assert.equal(nearestString(scene, count, point), string);
        }
      }
      for (const portrait of [false, true]) {
        const [x, y, width, height] = viewBounds(scene, 'neck', last - 3, last, portrait);
        const [px, py] = fretPoint(scene, { fret: last, string: count }, count);
        assert.ok(px > x && px < x + width && py > y && py < y + height, String(scene.id));
      }
    }
  }
});
