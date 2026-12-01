import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chordNamesFor, chordRoots, chordTypes, customChord, noteName, parseChordNotes, parseChordSymbol, spellChordPitch } from '../src/music/chord-symbol.ts';
import { openChordNames, curatedChords } from '../src/music/chord-shapes.ts';
import { findChordVoicings } from '../src/music/chord-voicings.ts';
import { formatPitch, pitchClass, semitoneIndex } from '../src/music/pitch.ts';

const defaults = { fretCount: 20, position: 'any', maxSpan: 4, allowBarre: true, completeOnly: false };
const search = (symbol, filters = {}) => findChordVoicings(parseChordSymbol(symbol), { ...defaults, ...filters });
const names = (symbol) => parseChordSymbol(symbol).tones.map(({ pitch }) => noteName(pitch));

test('symbols retain theory spelling, support alterations and distinguish slash bass from 6/9', () => {
  assert.deepEqual(names('D♭maj7'), ['D♭', 'F', 'A♭', 'C']);
  assert.deepEqual(names('C7(b9,#11)'), ['C', 'E', 'G', 'B♭', 'D♭', 'F♯']);
  assert.deepEqual(names('Cmaj7(no5)'), ['C', 'E', 'B']);
  assert.deepEqual(names('C6/9'), ['C', 'E', 'G', 'A', 'D']);
  assert.deepEqual(names('A minor'), ['A', 'C', 'E']);
  assert.ok(parseChordSymbol('C7alt').alternatives.length >= 2);
  assert.deepEqual(names('C/F♯'), ['C', 'E', 'G', 'F♯']);
  for (const symbol of ['M13', 'C7(foo)', 'C7(', 'C79', 'A/A/B']) assert.equal(parseChordSymbol(symbol), null);
});

test('each of twelve roots and every defined chord quality returns a playable shape with the required notes', () => {
  for (const root of chordRoots) {
    for (const type of chordTypes) {
      const chord = parseChordSymbol(root + type);
      const [first] = findChordVoicings(chord, defaults);
      assert.ok(first, chord.name);
      const sounded = new Set(first.pitches.filter(Boolean).map(pitchClass));
      assert.ok(chord.tones.every((tone) => !tone.required || sounded.has(pitchClass(tone.pitch))), chord.name);
      assert.ok(first.span <= defaults.maxSpan);
    }
  }
});

test('open chord defaults and G variants use the shared, audited shapes', () => {
  for (const name of openChordNames) {
    const first = search(name)[0];
    assert.equal(first.shape, curatedChords[name][0], name);
    assert.equal(first.omitted.length, 0);
  }
  const g = search('G').filter((shape) => shape.curated);
  assert.deepEqual(g.map((item) => item.key), ['3,2,0,0,0,3', '3,2,0,0,3,3']);
  assert.deepEqual(g.map((item) => formatPitch(item.pitches[4])), ['B3', 'D4']);
  assert.equal(search('C')[0].pitches[0], null);
  assert.equal(formatPitch(search('Dm')[0].lowest), 'D3');
});

test('slash bass uses the lowest sounding pitch and ranges and barres obey the filters', () => {
  for (const symbol of ['C/E', 'D/F♯', 'C/G', 'C/F♯']) {
    const chord = parseChordSymbol(symbol);
    const shapes = search(symbol);
    assert.ok(shapes.length);
    for (const voicing of shapes) {
      assert.equal(pitchClass(voicing.lowest), pitchClass(chord.bass));
      assert.equal(semitoneIndex(voicing.lowest), Math.min(...voicing.pitches.filter(Boolean).map(semitoneIndex)));
    }
  }
  const barred = search('Bm', { position: 'barre' });
  assert.ok(barred.length);
  for (const { shape } of barred) {
    assert.ok(shape.barres.length);
    for (const barre of shape.barres) {
      const covered = shape.strings.slice(6 - barre.fromString, 7 - barre.toString);
      assert.ok(covered.every((entry) => entry && entry.fret >= barre.fret));
    }
  }
  assert.ok(search('F', { allowBarre: false }).every(({ shape }) => !shape.barres?.length));
  const upper = search('D♭maj7', { position: 'upper', fretCount: 19 });
  assert.ok(upper.length);
  for (const { shape } of upper) assert.ok(shape.strings.every((entry) => !entry?.fret || entry.fret >= 5 && entry.fret <= 19));
  assert.equal(formatPitch(spellChordPitch(parseChordSymbol('D♭maj7'), upper[0].lowest)).includes('♯'), false);
});

test('custom pitch sets keep aliases and distinguish impossible full shapes from usable omissions', () => {
  const notes = parseChordNotes('A C E G');
  const names = chordNamesFor(notes, notes[0]);
  assert.ok(names.includes('Am7'));
  assert.ok(names.includes('C6/A'));
  assert.equal(parseChordNotes('C H'), null);
  const tooMany = parseChordNotes('C D E F♯ G A B♭');
  assert.deepEqual(findChordVoicings(customChord(tooMany, tooMany[0]), defaults), []);
  assert.ok(search('Cm13').some((voicing) => voicing.omitted.length > 0));
  assert.deepEqual(search('Cm13', { completeOnly: true }), []);
});
