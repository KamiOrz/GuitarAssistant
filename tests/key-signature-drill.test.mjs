import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeSignature, initialSignatureSettings, signatureAttempt, signatureDrillKeys, signatureDrillQuestion } from '../src/music/key-signature-drill.ts';
import { keyAt, signatureMarks } from '../src/music/key-signatures.ts';

test('one sharp implies G major or E minor according to the requested mode', () => {
  const entry = signatureDrillQuestion(0, 'common');
  assert.deepEqual([entry.major, entry.minor], ['G', 'E']);
  assert.deepEqual(signatureMarks(entry, 'treble').map(({ name }) => name), ['F♯']);
  assert.equal(signatureDrillKeys('full').length, 15);
  assert.equal(signatureDrillQuestion(0, 'full', -7).fifths, -7);
});

test('writing checks direction, order, missing notes and the absence of any signs', () => {
  assert.equal(gradeSignature(keyAt(-2), -1, ['B', 'E'], 'treble').correct, true);
  assert.deepEqual(gradeSignature(keyAt(-2), -1, ['E', 'B'], 'treble').items.map(({ correct }) => correct), [false, false]);
  assert.equal(gradeSignature(keyAt(-2), -1, ['B'], 'bass').correct, false);
  assert.equal(gradeSignature(keyAt(0), 0, [], 'alto').correct, true);
  assert.deepEqual(signatureAttempt(1, ['F'], 'tenor').map(({ step }) => step), [6]);
});

test('circle deep links carry mode and keep advanced key spellings available', () => {
  assert.deepEqual(initialSignatureSettings(new URLSearchParams('key=-7&mode=minor')), { fifths: -7, mode: 'minor', level: 'full' });
  assert.deepEqual(initialSignatureSettings(new URLSearchParams('key=9&mode=unknown')), { fifths: undefined, mode: 'major', level: 'common' });
});
