import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chordSheetKey, chordSheetRuns, originalChordSheet, readChordSheet, transposeChordSheet } from '../src/music/chord-sheet.ts';

test('moves slash bass and key metadata while preserving lyrics, sections, tabs and line endings', () => {
  const original = '{title: Original}\r\n{key: C}\r\n\r\n{sov: Verse}\r\n[C/E]First line [*soft][G7]with a chord\r\n{eov}\r\n{sot}\r\nA|-[C]-\r\n{eot}\r\n{soc: Chorus}\r\n{key: G}\r\n[Em]Second line [N.C.]wait\r\n{eoc}\r\n# [C] stays here\r\n';
  const newKey = { tonic: 'D', mode: 'major' };
  const transposed = transposeChordSheet(original, chordSheetKey(original), newKey);
  assert.equal(transposed, '{title: Original}\r\n{key: D}\r\n\r\n{sov: Verse}\r\n[D/F♯]First line [*soft][A7]with a chord\r\n{eov}\r\n{sot}\r\nA|-[C]-\r\n{eot}\r\n{soc: Chorus}\r\n{key: A}\r\n[F♯m]Second line [N.C.]wait\r\n{eoc}\r\n# [C] stays here\r\n');
  assert.deepEqual(chordSheetKey(transposed), newKey);
  assert.equal(transposeChordSheet(original, newKey, newKey), original);
});

test('preview runs keep internal syllable anchors and retain annotations and unknown text', () => {
  assert.deepEqual(chordSheetRuns('a [C]lan[G7]tern [*soft]glow [Stanza]'), [
    { text: 'a ' }, { chord: 'C', text: 'lan' }, { chord: 'G7', text: 'tern ' }, { annotation: 'soft', text: 'glow [Stanza]' },
  ]);
  const lines = readChordSheet(originalChordSheet);
  assert.deepEqual(lines.filter(({ kind }) => kind === 'section').map(({ section }) => section), ['verse', 'chorus']);
  assert.equal(lines.map(({ raw, newline }) => raw + newline).join(''), originalChordSheet);
});

test('minor key metadata and nested tab text survive a transposition', () => {
  const source = '{key: A minor}\n{soc}\n[Am]word\n{sot}\ne [F]\n{eot}\n[G/E]word\n{eoc}';
  assert.deepEqual(chordSheetKey(source), { tonic: 'A', mode: 'minor' });
  assert.equal(transposeChordSheet(source, chordSheetKey(source), { tonic: 'B', mode: 'minor' }),
    '{key: Bm}\n{soc}\n[Bm]word\n{sot}\ne [F]\n{eot}\n[A/F♯]word\n{eoc}');
});
