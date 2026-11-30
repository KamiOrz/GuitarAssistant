import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCShape, pitchAtPosition, pitchesForShape, standardTuning } from '../src/music/guitar.ts';
import { formatPitch, parsePitch, samePitch, semitoneIndex } from '../src/music/pitch.ts';

test('standard tuning uses sixth-to-first string order and the fifth-fret match', () => {
  assert.deepEqual(standardTuning.map(formatPitch), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  const fretted = pitchAtPosition({ string: 6, fret: 5 });
  const open = pitchAtPosition({ string: 5, fret: 0 });
  assert.equal(formatPitch(fretted), 'A2');
  assert.ok(samePitch(fretted, open));
  assert.equal(formatPitch(pitchAtPosition({ string: 1, fret: 12 })), 'E5');
});

test('capo 2 raises every sounding note of open C by two semitones and keeps the mute', () => {
  const original = pitchesForShape(openCShape);
  const capo = pitchesForShape(openCShape, standardTuning, 2);
  assert.deepEqual(original.map((pitch) => pitch && formatPitch(pitch)), [null, 'C3', 'E3', 'G3', 'C4', 'E4']);
  assert.deepEqual(capo.map((pitch) => pitch && formatPitch(pitch)), [null, 'D3', 'F♯3', 'A3', 'D4', 'F♯4']);
  for (let stringIndex = 1; stringIndex < 6; stringIndex++) {
    assert.equal(semitoneIndex(capo[stringIndex]) - semitoneIndex(original[stringIndex]), 2);
  }
});

test('positions follow alternate tuning and reject invalid coordinates', () => {
  const dropD = [parsePitch('D2'), ...standardTuning.slice(1)];
  assert.equal(formatPitch(pitchAtPosition({ string: 6, fret: 7 }, dropD)), 'A2');
  for (const string of [0, 7]) assert.throws(() => pitchAtPosition({ string, fret: 0 }), RangeError);
  for (const fret of [-1, 1.5, NaN]) assert.throws(() => pitchAtPosition({ string: 1, fret }), RangeError);
  assert.throws(() => pitchAtPosition({ string: 1, fret: 0 }, standardTuning, -1), RangeError);
});
