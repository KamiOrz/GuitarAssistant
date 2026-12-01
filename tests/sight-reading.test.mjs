import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstSightNote, sightBoard, sightGrade, sightPool } from '../src/music/sight-reading.ts';
import { referenceClefs, staffWritten } from '../src/music/note-reference.ts';
import { formatPitch, parsePitch, samePitch } from '../src/music/pitch.ts';

test('default guitar exercise starts at written E5 and accepts every E4 fingering', () => {
  const question = firstSightNote(sightPool('guitar', 'usual', 'fret', false, 12), 'guitar');
  assert.equal(formatPitch(staffWritten(question, 'guitar')), 'E5');
  const locations = sightBoard.filter((note) => note.fret <= 12 && samePitch(note.pitch, question));
  assert.ok(locations.some((note) => note.string === 1 && note.fret === 0));
  assert.ok(locations.length > 1);
  for (const note of locations) assert.equal(sightGrade('fret', question, note.pitch).correct, true);
  assert.equal(sightGrade('fret', question, parsePitch('E3')).correct, false);
});

test('enharmonic answers separate sounding pitch from spelling and match the question mode', () => {
  const flat = parsePitch('B♭4');
  const sharp = parsePitch('A♯4');
  assert.deepEqual(sightGrade('name', flat, sharp), { sound: true, spelling: false, correct: false });
  assert.deepEqual(sightGrade('staff', flat, sharp), { sound: true, spelling: false, correct: false });
  assert.deepEqual(sightGrade('fret', flat, sharp), { sound: true, spelling: false, correct: true });
});

test('each selectable clef and range can generate playable fret questions with accidentals', () => {
  for (const clef of referenceClefs) for (const range of ['staff', 'usual', 'ledger']) {
    const pool = sightPool(clef, range, 'fret', true, 12);
    assert.ok(pool.length > 2);
    assert.ok(pool.every((note) => note.accidental !== 0 && sightBoard.some((point) => point.fret <= 12 && samePitch(note, point.pitch))));
  }
});
