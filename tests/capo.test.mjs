import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertProgression, getChordShape, parseProgression, recommendCapos, shapePositions, shiftKey } from '../src/music/capo.ts';
import { acousticFretboardFromSearch } from '../src/music/fretboard.ts';
import { formatPitch, pitchClass } from '../src/music/pitch.ts';

const major = (tonic) => ({ tonic, mode: 'major' });
const minor = (tonic) => ({ tonic, mode: 'minor' });
const song = parseProgression('E – A – B – C♯m');
const text = (tokens) => tokens.map((token) => token.text).join('');

test('prefer familiar shapes while matching the selected sounding key and limits', () => {
  const options = { source: major('E'), target: major('E'), progression: song, preferred: major('D'), onlyPreferred: false, highest: 7, includeOpen: true };
  const [selected, ...alternatives] = recommendCapos(options);
  assert.deepEqual([selected.shape.tonic, selected.fret, selected.open, selected.barre, selected.unknown], ['D', 2, 3, 1, 0]);
  assert.ok(alternatives.some((plan) => plan.shape.tonic === 'C' && plan.fret === 4));
  const [raised] = recommendCapos({ ...options, target: major('F') });
  assert.deepEqual([raised.shape.tonic, raised.fret], ['D', 3]);
  assert.deepEqual(recommendCapos({ ...options, preferred: major('C'), onlyPreferred: true, highest: 3 }), []);
  assert.equal(recommendCapos({ ...options, preferred: major('C'), onlyPreferred: true, highest: 4 })[0].fret, 4);
  assert.deepEqual(recommendCapos({ ...options, preferred: major('E'), onlyPreferred: true, highest: 0, includeOpen: false }), []);
  assert.deepEqual(recommendCapos({ ...options, preferred: major('E'), onlyPreferred: true, highest: 12 }).map((plan) => plan.fret), [0, 12]);
});

test('known capo resolves both directions without changing mode', () => {
  assert.deepEqual(shiftKey(major('C'), 2), major('D'));
  assert.deepEqual(shiftKey(major('E'), -2), major('D'));
  assert.deepEqual(shiftKey(minor('A'), 2), minor('B'));
  assert.deepEqual(shiftKey(major('G♭'), 0), major('G♭'));
});

test('convert chord roots and bass notes while keeping the original layout and unfamiliar tokens', () => {
  assert.equal(text(convertProgression(song, major('E'), major('D'))), 'D – G – A – Bm');
  assert.equal(text(convertProgression(song, major('E'), major('F'))), 'F – B♭ – C – Dm');
  const slashes = parseProgression('C/E | G7\nAm – ?');
  assert.equal(text(convertProgression(slashes, major('C'), major('D'))), 'D/F♯ | A7\nBm – ?');
  assert.deepEqual(slashes.filter((token) => token.invalid).map((token) => token.text), ['?']);
  assert.equal(text(convertProgression(parseProgression('Am–F–C–G'), minor('A'), minor('B'))), 'Bm–G–D–A');
  assert.equal(text(convertProgression(parseProgression('Bb/D'), major('B♭'), major('D♭'))), 'Db/F');
  assert.equal(text(convertProgression(parseProgression('Cmaj7  N.C.  Gsus4'), major('C'), major('D'))), 'Dmaj7  N.C.  Asus4');
});

test('audited wood-guitar shapes retain pitch classes and shift physical positions under capo', () => {
  const knownShapes = {
    C: [0, 4, 7], D: [2, 6, 9], E: [4, 8, 11], G: [2, 7, 11], A: [1, 4, 9],
    Am: [0, 4, 9], Dm: [2, 5, 9], Em: [4, 7, 11], F: [0, 5, 9], Bm: [2, 6, 11],
  };
  for (const [name, expected] of Object.entries(knownShapes)) {
    const shape = getChordShape(parseProgression(name)[0].chord);
    assert.ok(shape, name);
    const positions = shapePositions(shape, 0);
    assert.deepEqual([...new Set(positions.flatMap((position) => position.pitch ? [pitchClass(position.pitch)] : []))].sort((a, b) => a - b), expected, name);
  }
  const positions = shapePositions(getChordShape(parseProgression('C')[0].chord), 2);
  assert.deepEqual(positions.map((position) => position.fret), [null, 5, 4, 2, 3, 2]);
  assert.deepEqual(positions.map((position) => position.pitch ? formatPitch(position.pitch) : null), [null, 'D3', 'F♯3', 'A3', 'D4', 'F♯4']);
  assert.equal(getChordShape(parseProgression('C/E')[0].chord), undefined);
});

test('linked interactive fretboard restores valid physical wood-guitar positions', () => {
  assert.deepEqual(acousticFretboardFromSearch(new URLSearchParams('frets=19&capo=2&string=5&fret=2')), {
    fretCount: 19, capo: 2, selection: { string: 5, fret: 2 },
  });
  assert.deepEqual(acousticFretboardFromSearch(new URLSearchParams('frets=22&capo=-3&string=7&fret=2')), {
    fretCount: 20, capo: 0, selection: null,
  });
  assert.equal(acousticFretboardFromSearch(new URLSearchParams('capo=2&string=5&fret=0')).selection, null);
});
