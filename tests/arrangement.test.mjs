import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMidi } from 'midi-file';
import { arrangementGridSteps, buildArrangement, defaultArrangement, parseArrangementBars, transposeArrangementText } from '../src/music/arrangement.ts';
import { encodeArrangementMidi, encodeArrangementWav, readArrangementMidi } from '../src/music/arrangement-files.ts';

test('segments repeat at precise bar boundaries and share onsets across sampled tracks', () => {
  const input = defaultArrangement();
  const arrangement = buildArrangement(input);
  assert.deepEqual(arrangement.invalid, []);
  assert.equal(arrangement.bars.length, 10);
  assert.equal(arrangement.length, 480);
  assert.deepEqual(arrangement.bars.map(({ name }) => name), ['A','A','A','A','A','A','A','A','B','B']);
  for (const start of [0, 48, 192, 384]) {
    assert.deepEqual(new Set(arrangement.events.filter(({ at }) => at === start).map(({ track }) => track)), new Set(['drums', 'bass', 'harmony']));
  }
  assert.ok(arrangement.candidates.get('D/F♯')?.options.length);
  assert.equal(arrangementGridSteps('6/8'), 12);
  const compound = buildArrangement({ ...input, meter: '6/8' });
  assert.equal(compound.bars.length, 10);
  assert.equal(compound.length, 360);
  assert.ok(compound.events.some(({ track, at }) => track === 'bass' && at === 36));
});

test('explicit durations and transposition preserve bars, slash bass and packed modifiers', () => {
  const body = 'C/E:1.5 G7(♭9,♯11):2.5 |\nAm D7';
  assert.deepEqual(parseArrangementBars(body, '4/4')[0].map(({ ticks }) => ticks), [18,30]);
  assert.equal(parseArrangementBars(body, '6/8'), undefined);
  assert.equal(parseArrangementBars('C:4 D', '4/4'), undefined);
  assert.match(transposeArrangementText(body, { tonic: 'C', mode: 'major' }, 2).body, /^D\/F♯:1.5 A7\(♭9,♯11\):2.5 \|\nBm E7$/);
});

test('MIDI roundtrip retains tempo, compound meter, multiple tracks and exact end ticks', () => {
  const input = { ...defaultArrangement(), meter: '6/8', bpm: 120 };
  const arranged = buildArrangement(input);
  const file = encodeArrangementMidi(arranged, input.bpm, input.meter);
  const midi = parseMidi(file);
  assert.equal(midi.header.format, 1);
  assert.equal(midi.header.ticksPerBeat, 480);
  assert.equal(midi.tracks.length, 4);
  assert.ok(midi.tracks.every((track) => track.reduce((time, { deltaTime }) => time + deltaTime, 0) === 14400));
  assert.deepEqual(midi.tracks[0].find(({ type }) => type === 'timeSignature'), { deltaTime: 0, meta: true, type: 'timeSignature', numerator: 6, denominator: 8, metronome: 36, thirtyseconds: 8 });
  const reference = readArrangementMidi('original.mid', file);
  assert.equal(reference.bpm, 120);
  assert.equal(reference.meter, '6/8');
  assert.equal(reference.length, 360);
  assert.ok(reference.events.some(({ sound }) => sound === 'kick'));
  assert.ok(reference.events.some(({ sound }) => sound === 'piano'));
  assert.throws(() => readArrangementMidi('bad.mid', new Uint8Array([1, 2, 3])));
});

test('PCM WAV encoding preserves frame length, mono format and saturates safely', () => {
  const buffer = encodeArrangementWav(new Float32Array([-2, 0, 2]), 44100);
  const data = new DataView(buffer);
  assert.equal(buffer.byteLength, 50);
  assert.equal(data.getUint16(22, true), 1);
  assert.equal(data.getUint32(24, true), 44100);
  assert.equal(data.getUint32(40, true), 6);
  assert.equal(data.getInt16(44, true), -32768);
  assert.equal(data.getInt16(48, true), 32767);
});
