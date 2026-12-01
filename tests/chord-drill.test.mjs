import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangeChordAudio, checkChordAnswer, checkChordFingering, chordDrillQuestion } from '../src/music/chord-drill.ts';
import { pitchAtString, standardTuning } from '../src/music/guitar.ts';
import { noteName, parsePitch, semitoneIndex } from '../src/music/pitch.ts';

test('C/E shares the same actual bass, TAB positions and playback pitches', () => {
  const question = chordDrillQuestion(0, 'triads', 'read');
  assert.equal(question.chord.name, 'C/E');
  assert.equal(noteName(question.pitches[0]), 'E');
  assert.equal(question.answer.inversion, 1);
  const sourcePitches = question.voicing.pitches.filter(Boolean).map(semitoneIndex).sort((a, b) => a - b);
  for (const arpeggio of [false, true]) {
    const route = arrangeChordAudio(question.pitches, arpeggio);
    assert.deepEqual(route.map(({ pitch }) => semitoneIndex(pitch)), sourcePitches);
    assert.deepEqual(route.map(({ delay }) => delay), sourcePitches.map((_, i) => arpeggio ? i * 185 : 0));
  }
  assert.equal(checkChordAnswer(question.answer, { root: 'C', quality: '', inversion: 1 }).correct, true);
  assert.equal(checkChordAnswer(question.answer, { root: 'E', quality: '', inversion: 1 }).root, false);
});

test('accepts different physical shapes for the same tones and checks the actual lowest pitch', () => {
  const { chord } = chordDrillQuestion(0, 'triads', 'build');
  const alternative = [pitchAtString(standardTuning, 4, 2, 0), pitchAtString(standardTuning, 3, 0, 0), pitchAtString(standardTuning, 2, 1, 0)];
  assert.equal(checkChordFingering(chord, alternative).correct, true);
  assert.deepEqual(checkChordFingering(chord, [parsePitch('E3'), parsePitch('C4'), parsePitch('F4')]).missing, ['G']);
  assert.deepEqual(checkChordFingering(chord, [...alternative, parsePitch('B4')]).extra, ['B']);
  assert.equal(checkChordFingering(chord, [...alternative, parsePitch('C3')]).bass, false);
});

test('expanded drills render playable seventh inversions with the exact low note and avoid symmetric aug by ear', () => {
  const examples = Array.from({ length: 20 }, (_, i) => chordDrillQuestion(i, 'sevenths', 'hear'));
  assert.ok(examples.some(({ answer }) => answer.inversion === 3));
  assert.ok(examples.every(({ answer }) => answer.quality !== 'aug'));
  for (const { chord, pitches } of examples) assert.equal(checkChordFingering(chord, pitches).correct, true);
});
