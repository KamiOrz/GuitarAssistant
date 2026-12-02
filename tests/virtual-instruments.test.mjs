import assert from 'node:assert/strict';
import test from 'node:test';
import { fretBounds, fretPoint, guitarScenes, nearestString, viewBounds } from '../src/music/guitar-stage.ts';
import { fretInlayCount, tuningsFor } from '../src/music/fretboard.ts';
import { formatPitch } from '../src/music/pitch.ts';
import { defaultTuning, instrumentShape, shapeNames, stringVoices, sweptStrings, virtualInstrumentIds } from '../src/music/virtual-instruments.ts';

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

test('classical guitar is an independent 19-fret stage with standard guitar sounding pitches', () => {
  assert.deepEqual(virtualInstrumentIds, ['acoustic', 'classical', 'electric', 'bass']);
  const [scene] = guitarScenes.classical;
  assert.equal(scene.id, 'nylon');
  assert.equal(scene.frets.length, 19);
  assert.deepEqual(notes('acoustic', 'open', [6, 5, 4, 3, 2, 1]), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  const [voice] = stringVoices(tuningsFor('acoustic').standard, [0, 0, 0, 0, 0, 19], [1], 0);
  assert.equal(formatPitch(voice.pitch), 'B5');
});

test('four-string bass preserves string order and open pitches', () => {
  assert.deepEqual(notes('bass', 'open', [4, 3, 2, 1]), ['E1', 'A1', 'D2', 'G2']);
  assert.deepEqual(shapeNames('bass'), ['open']);
});

test('photographic geometry preserves the actual fret count, string order and playable zoom', () => {
  assert.deepEqual(guitarScenes.acoustic.map(scene => scene.frets.length), [20]);
  assert.deepEqual(guitarScenes.electric.map(scene => scene.frets.length), [22, 22, 24]);
  assert.equal(guitarScenes.bass[0].frets.length, 20);
  for (const [instrument, models] of Object.entries(guitarScenes)) {
    const fretboard = instrument === 'classical' ? 'acoustic' : instrument;
    const count = tuningsFor(fretboard)[defaultTuning(fretboard)].length;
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
