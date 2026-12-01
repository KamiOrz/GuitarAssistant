import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatProgression, progressionKeyCandidates, readProgression, transposeProgression } from '../src/music/chord-progression.ts';

const key = (tonic, mode = 'major') => ({ tonic, mode });
const formatted = (text, from, to, input = 'chords', output = 'chords') =>
  formatProgression(transposeProgression(readProgression(text, input, from), from, to), output, to);

test('moves chord roots and slash bass in the target key with quality and layout intact', () => {
  assert.equal(formatted('C/E', key('C'), key('D')), 'D/F♯');
  assert.equal(formatted('| C/E  G7(♭9,♯11) |\n A-7  C6/9 |', key('C'), key('D')), '| D/F♯  A7(♭9,♯11) |\n Bm7  D6/9 |');
  assert.equal(formatted('G-D-Em-C', key('G'), key('C')), 'C-G-Am-F');
  assert.equal(formatted('G–D–Em–C', key('G'), key('C'), 'chords', 'roman'), 'I–V–vi–IV');
});

test('reads and formats Roman and Nashville charts with explicit bass and quality', () => {
  assert.equal(formatted('| I/3 V7 ii7 viiø7 |', key('C'), key('D'), 'roman'), '| D/F♯ A7 Em7 C♯m7♭5 |');
  assert.equal(formatted('1 5/7 6m 4 16/9', key('G'), key('C'), 'numbers'), 'C G/B Am F C6/9');
  assert.equal(formatted('Am F E7 Dm', key('A','minor'), key('D','minor'), 'chords', 'numbers'), '1m ♭6 57 4m');
  assert.equal(formatted('i°Maj7', key('C'), key('D'), 'roman'), 'DdimMaj7');
  assert.equal(formatted('C/E Bm7♭5', key('C'), key('C'), 'chords', 'roman'), 'I/3 viiø7');
});

test('keeps bad tokens and markers available to correct and ranks plausible source keys', () => {
  const tokens = readProgression('G–D–Em–C\nN.C. /oops', 'chords', key('G'));
  assert.deepEqual(tokens.filter(({ kind }) => kind === 'invalid' || kind === 'rest').map(({ text, kind }) => [text, kind]),
    [['N.C.', 'rest'], ['/oops', 'invalid']]);
  assert.deepEqual(progressionKeyCandidates(tokens)[0], key('G'));
  assert.deepEqual(progressionKeyCandidates(readProgression('C', 'chords', key('C'))), []);
});
