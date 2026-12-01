import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findGlossaryTerms, glossary } from '../src/music/glossary.ts';
import { techniqueArticulations, techniquePhrase } from '../src/music/technique-practice.ts';

test('glossary searches equivalent bilingual names, symbols and aliases', () => {
  for (const query of ['palm mute', '闷音', 'P.M.', 'ＰＭ']) assert.equal(findGlossaryTerms(query)[0].id, 'palm-mute');
  assert.equal(findGlossaryTerms('♭')[0].id, 'flat');
  assert.deepEqual(findGlossaryTerms('×').map(({ id }) => id), ['dead-note', 'palm-mute']);
  assert.deepEqual(findGlossaryTerms('×', 'technique').map(({ id }) => id), ['palm-mute']);
  assert.deepEqual(findGlossaryTerms('no matching word'), []);
});

test('playable terms reuse real TAB articulations and in-range positions', () => {
  for (const term of glossary.filter(({ technique }) => technique)) {
    const phrase = techniquePhrase(term.technique);
    assert.equal(techniqueArticulations(phrase).length, phrase.length);
    assert.ok(phrase.every(({ string, fret }) => string >= 1 && string <= 6 && fret >= 0 && fret <= 20));
  }
  const palm = findGlossaryTerms('P.M.')[0];
  assert.equal(techniqueArticulations(techniquePhrase(palm.technique))[0].muted, true);
});
