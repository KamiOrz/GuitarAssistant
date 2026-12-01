import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScale, findScales, pentatonicPatterns, scaleIds, scalePositions, scaleQuery, scaleRoots, scaleRoute } from '../src/music/scales.ts';
import { formatPitch, noteName, pitchClass, semitoneIndex } from '../src/music/pitch.ts';
import { fretInlayCount, positionKey } from '../src/music/fretboard.ts';

test('scale tones keep their names and match recorded pitches on real string positions', () => {
  const minorPentatonic = createScale('A', 'minorPentatonic');
  assert.deepEqual(minorPentatonic.tones.map(({ pitch }) => noteName(pitch)), ['A', 'C', 'D', 'E', 'G']);
  const blues = createScale('A', 'blues');
  assert.equal(noteName(blues.tones.find(({ degree }) => degree === 'b5').pitch), 'E♭');
  assert.deepEqual(createScale('D♭', 'major').tones.map(({ pitch }) => noteName(pitch)), ['D♭', 'E♭', 'F', 'G♭', 'A♭', 'B♭', 'C']);
  for (const root of scaleRoots) {
    for (const type of scaleIds) {
      const scale = createScale(root, type);
      const allowed = new Set(scale.tones.map(({ pitch }) => pitchClass(pitch)));
      assert.equal(allowed.size, scale.tones.length);
      const positions = scalePositions(scale, 24);
      assert.ok(positions.every(({ pitch, fret }) => allowed.has(pitchClass(pitch)) && fret >= 0 && fret <= 24));
      for (const fretCount of [19, 24]) {
        const patterns = pentatonicPatterns(scale, scalePositions(scale, fretCount), fretCount);
        if (type.endsWith('Pentatonic')) {
          assert.equal(new Set(patterns.map(({ number }) => number)).size, 5);
          assert.ok(patterns.every(({ notes }) => notes.length === 12 && notes.every(Boolean)));
        } else assert.deepEqual(patterns, []);
      }
    }
  }
  assert.equal(fretInlayCount('electric', 24, 24), 2);
});

test('A minor shapes share exact string positions and play continuous routes starting on a tonic', () => {
  const scale = createScale('A', 'minorPentatonic');
  const boxes = pentatonicPatterns(scale, scalePositions(scale, 20), 20);
  const first = boxes.find((pattern) => pattern.number === 1);
  assert.deepEqual([first.first, first.last], [5, 8]);
  const second = boxes[boxes.indexOf(first) + 1];
  assert.equal(second.number, 2);
  const shared = first.notes.filter((note) => second.notes.some((neighbor) => positionKey(neighbor) === positionKey(note)));
  assert.ok(shared.some((note) => positionKey(note) === '6:8' && formatPitch(note.pitch) === 'C3'));
  assert.ok(shared.some((note) => positionKey(note) === '5:7' && formatPitch(note.pitch) === 'E3'));
  const up = scaleRoute(scale, first.notes, 'up');
  assert.equal(positionKey(up[0]), '6:5');
  assert.equal(formatPitch(up[0].pitch), 'A2');
  assert.ok(up.every((note, index) => index === 0 || semitoneIndex(note.pitch) > semitoneIndex(up[index - 1].pitch)));
  const down = scaleRoute(scale, first.notes, 'down');
  assert.equal(down[0].degree, '1');
  assert.ok(down.every((note, index) => index === 0 || semitoneIndex(note.pitch) < semitoneIndex(down[index - 1].pitch)));
  assert.deepEqual(scaleRoute(scale, first.notes, 'return'), [...up, ...up.slice(0, -1).reverse()]);
});

test('reverse lookup keeps scale aliases, non-scale tones and ambiguous chord input distinct', () => {
  const exact = findScales(scaleQuery('A C D E G', 'notes')).filter((item) => !item.outside.length);
  assert.ok(exact.some(({ root, type }) => root === 'A' && type === 'minorPentatonic'));
  assert.ok(exact.some(({ root, type }) => root === 'C' && type === 'majorPentatonic'));
  const near = findScales(scaleQuery('A C D E G F♯', 'notes'), 'A').find(({ type }) => type === 'minorPentatonic');
  assert.deepEqual(near.outside.map(noteName), ['F♯']);
  assert.ok(near.matched.length === 5 && near.unused.length === 0);
  const progression = scaleQuery('Am7 D7 Gmaj7', 'chords');
  assert.ok(findScales(progression).some(({ root, type, outside }) => root === 'G' && type === 'major' && !outside.length));
  assert.ok(scaleQuery('Am7 C7(b9,#11) G7', 'chords').some((note) => noteName(note) === 'D♭'));
  assert.equal(scaleQuery('C7alt', 'chords'), null);
});
