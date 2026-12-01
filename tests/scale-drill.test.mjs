import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareScaleTypes, gradeScaleMissing, scaleDrillFamilies, scaleDrillNotes, scaleDrillQuestion, scaleMissingChoices, scaleOrderChoices, scaleOrderMatches } from '../src/music/scale-drill.ts';
import { formatPitch, noteName, parsePitch, semitoneIndex } from '../src/music/pitch.ts';

test('A blues and A minor pentatonic differ by the blue note E flat', () => {
  const blues = scaleDrillQuestion(1, 'pentatonic', 'hear');
  const pentatonic = scaleDrillQuestion(0, 'pentatonic', 'hear');
  assert.equal(formatPitch(blues.tonic), 'A3');
  assert.equal(formatPitch(pentatonic.tonic), 'A3');
  const delta = compareScaleTypes('A', blues.scale.type, pentatonic.scale.type);
  assert.deepEqual(delta.missing.map(({ degree, pitch }) => [degree, noteName(pitch)]), [['b5', 'E♭']]);
  assert.deepEqual(delta.extra, []);
});

test('missing-note distractors can sound identical and still check spelling', () => {
  const { notes, missing } = scaleDrillQuestion(0, 'pentatonic', 'complete');
  const expected = notes[missing];
  assert.equal(formatPitch(expected), 'E♭4');
  const picks = scaleMissingChoices(expected);
  assert.equal(picks.length, 4);
  assert.ok(picks.some((pitch) => formatPitch(pitch) === 'D♯4'));
  assert.deepEqual(gradeScaleMissing(expected, parsePitch('D♯4')), { sound: true, spelling: false });
});

test('each family retains consistent ascending audio and independently graded order', () => {
  for (const family of Object.keys(scaleDrillFamilies)) for (let index = 0; index < 12; index++) {
    const { notes, scale, tonic } = scaleDrillQuestion(index, family, 'order');
    const audition = scaleDrillNotes(scale, tonic.octave).map(semitoneIndex);
    assert.ok(audition.every((pitch, i) => i === 0 || pitch > audition[i - 1]));
    assert.equal(audition.at(-1) - audition[0], 12);
    assert.deepEqual(scaleOrderMatches(notes.slice(1), notes.slice(1)), Array(notes.length - 1).fill(true));
    assert.ok(scaleOrderMatches(notes.slice(1), scaleOrderChoices(notes)).some((isSame) => !isSame));
  }
});
