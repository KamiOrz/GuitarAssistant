import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fretboardNotes, instruments, positionKey } from '../src/music/fretboard.ts';
import { answerPositions, gradeMemory, memoryQuestion, relativeFret } from '../src/music/fretboard-memory.ts';
import { formatPitch } from '../src/music/pitch.ts';

test('free-string A2 accepts both positions while a six-string constraint rejects the other', () => {
  const visible = fretboardNotes(instruments.acoustic.tunings.standard, 12, 0);
  const question = memoryQuestion({ mode: 'find', visible });
  assert.equal(formatPitch(question.note.pitch), 'A2');
  const yes = answerPositions(question, visible);
  assert.deepEqual(yes.map(positionKey), ['6:5', '5:0']);
  assert.deepEqual(yes.map((note) => gradeMemory(question, note)), ['correct', 'correct']);
  assert.equal(gradeMemory(question, yes[1], 6), 'string');
  assert.deepEqual(answerPositions(question, visible, 6).map(positionKey), ['6:5']);
  const a3 = visible.find(({ pitch }) => formatPitch(pitch) === 'A3');
  assert.equal(gradeMemory(question, a3), 'octave');
});

test('Drop D uses actual sounding pitch and capo-relative TAB still requires the physical string', () => {
  const drop = fretboardNotes(instruments.acoustic.tunings.dropD, 12, 0);
  const question = memoryQuestion({ mode: 'find', visible: drop });
  assert.deepEqual(answerPositions(question, drop).map(positionKey), ['6:7', '5:0']);
  const capped = fretboardNotes(instruments.acoustic.tunings.standard, 12, 2);
  const tab = memoryQuestion({ mode: 'tab', visible: capped, string: 5 }, undefined, () => 0);
  assert.equal(relativeFret(tab.note, 2), 0);
  assert.equal(positionKey(tab.note), '5:2');
  assert.equal(gradeMemory(tab, tab.note), 'correct');
  assert.equal(gradeMemory(tab, { ...tab.note, fret: 0 }), 'position');
});

test('recognition uses distinct nearby sounding pitches and technique targets are two physical frets away', () => {
  const visible = fretboardNotes(instruments.acoustic.tunings.standard, 12, 0);
  const name = memoryQuestion({ mode: 'name', visible }, undefined, () => 0);
  assert.equal(new Set(name.options.map(formatPitch)).size, 4);
  assert.equal(name.options.filter((pitch) => gradeMemory(name, pitch) === 'correct').length, 1);
  const technique = memoryQuestion({ mode: 'technique', visible, string: 3 }, undefined, () => 0);
  assert.equal(technique.note.string, technique.from.string);
  assert.equal(Math.abs(technique.note.fret - technique.from.fret), 2);
  assert.equal(gradeMemory(technique, technique.from), 'position');
});
