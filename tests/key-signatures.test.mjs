import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyAt, keyChords, keyComparison, keys, keyScale, nearbyKeys, parallelKey, progressions, signatureMarks, wheel } from '../src/music/key-signatures.ts';
import { parseChordSymbol } from '../src/music/chord-symbol.ts';
import { noteName, pitchClass } from '../src/music/pitch.ts';

test('the 12 sectors preserve 15 written signatures across key spellings', () => {
  assert.equal(wheel.length, 12);
  assert.equal(wheel.flat().length, 15);
  for (const key of keys) {
    const sig = signatureMarks(key, 'treble');
    assert.equal(sig.length, Math.abs(key.fifths));
    for (const mode of ['major', 'minor']) {
      const scale = keyScale(key, mode).tones.map(({ pitch }) => noteName(pitch));
      assert.deepEqual(scale.filter((note) => note.length > 1).sort(), sig.map(({ name }) => name).sort());
    }
  }
  assert.deepEqual(signatureMarks(keyAt(6), 'treble').map(({ name }) => name), ['F♯', 'C♯', 'G♯', 'D♯', 'A♯', 'E♯']);
  assert.deepEqual(signatureMarks(keyAt(-6), 'bass').map(({ name }) => name), ['B♭', 'E♭', 'A♭', 'D♭', 'G♭', 'C♭']);
  assert.deepEqual(['treble', 'bass', 'alto', 'tenor'].map((clef) => signatureMarks(keyAt(1), clef)[0].step), [0, 2, 1, 6]);
});

test('all diatonic chords match the existing chord parser in every key and mode', () => {
  const sortedClasses = (pitches) => pitches.map(pitchClass).sort((a, b) => a - b);
  for (const key of keys) {
    for (const mode of ['major', 'minor', 'harmonic']) {
      for (const seventh of [false, true]) for (const chord of keyChords(key, mode, seventh)) {
        const known = parseChordSymbol(chord.symbol);
        assert.ok(known, chord.symbol);
        assert.deepEqual(sortedClasses(chord.pitches), sortedClasses(known.tones.map(({ pitch }) => pitch)), chord.symbol);
      }
    }
  }
  const chords = keyChords(keyAt(1), 'major', false);
  assert.deepEqual(progressions.pop.degrees.map((degree) => chords[degree].symbol), ['G', 'D', 'Em', 'C']);
  assert.equal(keyChords(keyAt(0), 'minor', false)[4].symbol, 'Em');
  assert.equal(keyChords(keyAt(0), 'harmonic', false)[4].symbol, 'E');
});

test('relative, parallel and nearby keys follow their different relationships', () => {
  assert.equal(keyAt(1).minor, 'E');
  assert.equal(parallelKey(keyAt(1), 'major').key.minor, 'G');
  assert.deepEqual(nearbyKeys(keyAt(1)).map(({ major }) => major), ['C', 'D']);
  const enharmonic = keyComparison(keyAt(6), 'major', keyAt(-6), 'major');
  assert.equal(enharmonic.pairs.length, 7);
  assert.ok(enharmonic.pairs.some(({ pitch, other }) => noteName(pitch) === 'F♯' && noteName(other) === 'G♭'));
  assert.deepEqual(enharmonic.firstOnly, []);
  const different = keyComparison(keyAt(1), 'major', keyAt(0), 'major');
  assert.deepEqual(different.firstOnly.map(noteName), ['F♯']);
  assert.deepEqual(different.secondOnly.map(noteName), ['F']);
});
