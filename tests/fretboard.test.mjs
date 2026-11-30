import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPositions, fretboardNotes, fretInlayCount, instruments, positionKey, tuningsFor } from '../src/music/fretboard.ts';
import { formatPitch, parsePitch } from '../src/music/pitch.ts';

function board(instrument, tuning, lastFret = 12, capo = 0) {
  return fretboardNotes(tuningsFor(instrument)[tuning], lastFret, capo);
}

function getPitch(notes, string, fret) {
  const position = notes.find((note) => note.string === string && note.fret === fret);
  return position && formatPitch(position.pitch);
}

test('standard guitars agree and Drop D remaps the sixth string', () => {
  const acoustic = board('acoustic', 'standard');
  assert.equal(acoustic.length, 78);
  assert.deepEqual(board('electric', 'standard'), acoustic);
  assert.deepEqual(findPositions(acoustic, parsePitch('A2'), false).map(positionKey), ['5:0', '6:5']);
  const dropD = board('electric', 'dropD');
  assert.equal(getPitch(dropD, 6, 5), 'G2');
  assert.equal(getPitch(dropD, 6, 7), 'A2');
});

test('four-string models preserve reentrant ukulele tuning and lower bass octaves', () => {
  assert.equal(getPitch(board('ukulele', 'highG'), 4, 0), 'G4');
  assert.equal(getPitch(board('ukulele', 'lowG'), 4, 0), 'G3');
  assert.equal(getPitch(board('ukulele', 'highG'), 3, 0), 'C4');
  const bass = board('bass', 'bassStandard');
  assert.equal(bass.length, 52);
  assert.equal(getPitch(bass, 4, 0), 'E1');
  assert.equal(getPitch(bass, 1, 0), 'G2');
  assert.equal(getPitch(bass, 5, 0), undefined);
});

test('capo uses physical fret numbers and excludes covered positions', () => {
  const notes = board('acoustic', 'standard', 12, 2);
  assert.equal(notes.length, 66);
  assert.equal(getPitch(notes, 5, 0), undefined);
  assert.equal(getPitch(notes, 5, 2), 'B2');
  assert.equal(getPitch(notes, 5, 5), 'D3');
});

test('note search distinguishes octaves, accepts enharmonics and reports no results', () => {
  const notes = board('acoustic', 'standard');
  const matches = findPositions(notes, parsePitch('A2'), true);
  assert.deepEqual([...new Set(matches.map(({ pitch }) => formatPitch(pitch)))], ['A2', 'A3', 'A4']);
  assert.deepEqual(findPositions(notes, parsePitch('F♯4'), false), findPositions(notes, parsePitch('G♭4'), false));
  assert.deepEqual(findPositions(notes, parsePitch('A6'), false), []);
});

test('physical fret counts cover representative instruments and bound note lookup', () => {
  for (const profile of Object.values(instruments)) {
    assert.ok(profile.fretCounts.includes(profile.defaultFretCount));
  }

  assert.ok(instruments.electric.fretCounts.includes(22));
  assert.ok(instruments.electric.fretCounts.includes(24));
  const electric24 = board('electric', 'standard', 24);
  assert.equal(electric24.length, 6 * 25);
  assert.equal(getPitch(electric24, 1, 24), 'E6');
  assert.deepEqual(findPositions(electric24, parsePitch('E6'), false).map(positionKey), ['1:24']);
  assert.deepEqual(findPositions(board('electric', 'standard', 22), parsePitch('E6'), false), []);

  assert.equal(getPitch(board('acoustic', 'standard', 20), 1, 20), 'C6');
  assert.equal(getPitch(board('ukulele', 'highG', 12), 1, 13), undefined);
  assert.equal(getPitch(board('bass', 'bassStandard', 24), 1, 24), 'G4');
});

test('fret inlays follow the instrument and never extend past its last fret', () => {
  const at = (instrument, count) => Array.from({ length: count + 1 }, (_, fret) => [fret, fretInlayCount(instrument, count, fret)])
    .filter(([, markers]) => markers > 0);

  assert.deepEqual(at('acoustic', 20), [[3, 1], [5, 1], [7, 1], [9, 1], [12, 2], [15, 1], [17, 1]]);
  assert.deepEqual(at('electric', 24), [[3, 1], [5, 1], [7, 1], [9, 1], [12, 2], [15, 1], [17, 1], [19, 1], [21, 1], [24, 2]]);
  assert.equal(fretInlayCount('electric', 22, 24), 0);
  assert.deepEqual(at('ukulele', 12), [[5, 1], [7, 1], [10, 1]]);
  assert.deepEqual(at('ukulele', 18), [[5, 1], [7, 1], [10, 1], [12, 1]]);
  assert.equal(fretInlayCount('bass', 20, 21), 0);
  assert.equal(fretInlayCount('bass', 24, 24), 2);
});
