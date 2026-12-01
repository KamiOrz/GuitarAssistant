import assert from 'node:assert/strict';
import { test } from 'node:test';
import { originalTab, readAsciiTab, tabCanUseInstrument, tabHistory, tabMeasureTicks, tabSchedule, writeAsciiTab } from '../src/music/tab-editor.ts';
import { formatPitch } from '../src/music/pitch.ts';

test('open strings, rests, simultaneous notes and slide timings follow actual bar durations', () => {
  const doc = { ...originalTab(), bpm: 120 };
  const scheduled = tabSchedule(doc);
  assert.equal(scheduled.duration, 4);
  assert.deepEqual(scheduled.events.slice(0, 4).map(({ at, duration }) => [at, duration]), [[0, .5], [.5, .5], [1, .5], [1.5, .5]]);
  assert.equal(formatPitch(scheduled.events[0].notes[0].pitch), 'E4');
  assert.equal(scheduled.events[1].notes.length, 0);
  assert.equal(scheduled.events[2].notes[0].glide, 2);
  assert.deepEqual(scheduled.events[4].notes.map(({ pitch }) => formatPitch(pitch)), ['C3', 'E3', 'G3']);
  assert.equal(scheduled.events[4].at, 2);
  assert.equal(tabMeasureTicks(doc.measures[1]), 48);
});

test('ASCII preserves physical string numbers and paired techniques but flags durations as unknown', () => {
  const text = 'e|0-----|--24--|\nB|1-----|------|\nG|--5/7-|------|\nD|------|------|\nA|------|------|\nD|------|0-----|';
  const parsed = readAsciiTab(text);
  assert.equal(parsed.tuning, 'dropD');
  assert.equal(parsed.measures.length, 2);
  assert.deepEqual(parsed.measures[0].events[0].notes.map(({ string, fret }) => [string, fret]), [[1, 0], [2, 1]]);
  assert.deepEqual(parsed.measures[0].events[1].notes[0], { string: 3, fret: 5, technique: 'slide', target: 7 });
  assert.ok(parsed.measures.every(({ events }) => events.every((event) => event.unknown)));
  const doc = { ...originalTab(), ...parsed, instrument: 'electric' };
  assert.equal(tabCanUseInstrument(doc, 'acoustic'), false);
  assert.equal(tabCanUseInstrument(doc, 'electric'), true);
  assert.equal(formatPitch(tabSchedule(doc).events[2].notes[0].pitch), 'D2');
  assert.deepEqual(readAsciiTab(writeAsciiTab(doc)).measures, parsed.measures);
  assert.equal(readAsciiTab(text.replace('24', '124')), undefined);
});

test('undo and redo restore exact notes and reject stale redo after a different edit', () => {
  const original = originalTab();
  const edited = { ...original, tuning: 'dropD' };
  let history = tabHistory({ past: [], present: original, future: [] }, edited);
  history = tabHistory(history, 'undo');
  assert.equal(history.present, original);
  assert.equal(tabHistory(history, 'redo').present, edited);
  assert.equal(tabHistory(history, { ...original, bpm: 100 }).future.length, 0);
});
