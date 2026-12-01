import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orientArpeggio, practiceScaleRoute, threeStringVoicings, triadKinds } from '../src/music/arpeggio-practice.ts';
import { pitchAtString, standardTuning } from '../src/music/guitar.ts';
import { formatPitch, pitchClass, semitoneIndex } from '../src/music/pitch.ts';
import { createScale, scaleRoots } from '../src/music/scales.ts';

test('C triad inversions spell the actual note sequence on string group 3–2–1', () => {
  const choices = threeStringVoicings('C', '', 3, 0, 15, 5);
  assert.deepEqual(choices.map((group) => group[0].map(({ pitch }) => pitch.letter).join('')), ['CEG', 'EGC', 'GCE']);
  assert.deepEqual(choices[0][0].map(({ string, fret, pitch }) => [string, fret, formatPitch(pitch)]),
    [[3, 5, 'C4'], [2, 5, 'E4'], [1, 3, 'G4']]);
  assert.ok(threeStringVoicings('C', '', 3, 15, 15, 15).every((group) => group.length === 0));
  assert.ok(threeStringVoicings('C', '', 3, 0, 20, 17)[0][0][0].fret > 5);
});

test('all rendered voicings preserve string order, physical frets, real pitch and span', () => {
  for (const root of scaleRoots) for (const quality of triadKinds) for (const low of [3, 4, 5, 6]) {
    const choices = threeStringVoicings(root, quality, low, 0, 20, 5);
    for (const inversion of choices) for (const route of inversion) {
      assert.deepEqual(route.map(({ string }) => string), [low, low - 1, low - 2]);
      const indexes = route.map(({ pitch }) => semitoneIndex(pitch));
      assert.ok(indexes[0] < indexes[1] && indexes[1] < indexes[2]);
      assert.ok(indexes[2] - indexes[0] < 12);
      for (const { pitch, fret, string } of route) assert.equal(semitoneIndex(pitch), semitoneIndex(pitchAtString(standardTuning, string, fret)));
    }
  }
});

test('practice routes stay in the selected range and return without repeating the high point', () => {
  const scale = createScale('G', 'major');
  const going = practiceScaleRoute(scale, 4, 0, 15, 'up');
  const route = practiceScaleRoute(scale, 4, 0, 15, 'return');
  assert.ok(going.length >= 7);
  assert.equal(route.length, going.length * 2 - 1);
  assert.equal(pitchClass(route[0].pitch), pitchClass(scale.root));
  assert.deepEqual(route, orientArpeggio(going, 'return'));
  assert.ok(route.every(({ string, fret }) => string >= 2 && string <= 4 && fret >= 0 && fret <= 15));
  assert.deepEqual(orientArpeggio(going, 'down'), [...going].reverse());
});
