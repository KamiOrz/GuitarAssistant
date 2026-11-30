import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatPitch,
  guitarSoundingPitch,
  guitarWrittenPitch,
  parsePitch,
  pitchClass,
  pitchFrequency,
  samePitch,
  sameSpelling,
  semitoneIndex,
} from '../src/music/pitch.ts';

function note(text) {
  const pitch = parsePitch(text);
  assert.ok(pitch, `Expected a valid note: ${text}`);
  return pitch;
}

test('an octave doubles the frequency and preserves the pitch class', () => {
  const a3 = note('A3');
  const a4 = note('A4');
  assert.equal(semitoneIndex(a4), 69);
  assert.equal(pitchFrequency(a3), 220);
  assert.equal(pitchFrequency(a4), 440);
  assert.equal(pitchClass(a3), 9);
  assert.equal(pitchClass(a4), 9);
  assert.equal(samePitch(a3, a4), false);
});

test('enharmonic notes share frequency and retain their written names', () => {
  const fSharp = note(' f#4 ');
  const gFlat = note('G♭4');
  assert.equal(pitchClass(fSharp), 6);
  assert.equal(pitchClass(gFlat), 6);
  assert.equal(pitchFrequency(fSharp), pitchFrequency(gFlat));
  assert.ok(Math.abs(pitchFrequency(fSharp) - 369.9944227116) < 1e-8);
  assert.equal(samePitch(fSharp, gFlat), true);
  assert.equal(sameSpelling(fSharp, gFlat), false);
  assert.equal(sameSpelling(fSharp, note('F♯4')), true);
  assert.equal(formatPitch(fSharp), 'F♯4');
  assert.equal(formatPitch(gFlat), 'G♭4');
});

test('accidentals can carry over to the neighbouring octave', () => {
  assert.equal(samePitch(note('B♯3'), note('C4')), true);
  assert.equal(samePitch(note('Cb4'), note('B3')), true);
  assert.equal(samePitch(note('Bx3'), note('C♯4')), true);
  assert.equal(samePitch(note('Dbb4'), note('C4')), true);
  assert.equal(pitchClass(note('C♭−1')), 11);
  assert.equal(semitoneIndex(note('C♭−1')), -1);
});

test('guitar notation shifts the octave while preserving the spelling', () => {
  const sounding = note('E4');
  const written = guitarWrittenPitch(sounding);
  assert.equal(formatPitch(written), 'E5');
  assert.deepEqual(guitarSoundingPitch(written), sounding);
  assert.equal(formatPitch(guitarWrittenPitch(note('G♭4'))), 'G♭5');
});

test('the parser rejects incomplete, malformed and out-of-range numbers', () => {
  for (const text of ['', 'F♯', 'H4', 'E 4', 'C#b4', 'G4.5', 'D4junk', 'A99999', 'B-99999', 'C9007199254740992']) {
    assert.equal(parsePitch(text), null, text);
  }
});
