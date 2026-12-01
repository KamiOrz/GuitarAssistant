import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPitch, parsePitch, semitoneIndex } from '../src/music/pitch.ts';
import { noteOffMessage, noteOnMessage, pitchFromMidi, pitchFromStaff, pitchToDegree, referenceClefs, staffStep, staffWritten } from '../src/music/note-reference.ts';

test('all clefs round-trip written staff steps while guitar notation sounds an octave lower', () => {
  const e4 = parsePitch('E4');
  assert.equal(formatPitch(staffWritten(e4, 'guitar')), 'E5');
  assert.equal(staffStep(e4, 'guitar'), 7);
  for (const clef of referenceClefs) for (const name of ['E4', 'C♯3', 'G♭4', 'B♯2']) {
    const note = parsePitch(name);
    assert.deepEqual(pitchFromStaff(staffStep(note, clef), clef, note.accidental), note);
  }
});

test('fixed and movable solfege change labels while preserving pitch identity and octave', () => {
  const e4 = parsePitch('E4');
  assert.equal(pitchToDegree(e4, parsePitch('C4')).solfege, 'Mi');
  assert.equal(pitchToDegree(e4, parsePitch('D4')).solfege, 'Re');
  assert.equal(pitchToDegree(parsePitch('D3'), parsePitch('D4')).octave, -1);
  assert.deepEqual(pitchToDegree(parsePitch('F4'), parsePitch('D4')), { number: 3, octave: 0, sign: '♭', solfege: '♭Mi' });
  assert.equal(semitoneIndex(parsePitch('G♭4')), semitoneIndex(parsePitch('F♯4')));
});

test('MIDI number and one-byte note status decoding follow the shared pitch model', () => {
  for (let note = 0; note < 128; note++) assert.equal(semitoneIndex(pitchFromMidi(note)), note);
  assert.deepEqual(noteOnMessage(Uint8Array.of(0x92, 64, 90)), { number: 64, velocity: 90, channel: 2 });
  assert.deepEqual(noteOffMessage(Uint8Array.of(0x92, 64, 0)), { number: 64, channel: 2 });
  assert.deepEqual(noteOffMessage(Uint8Array.of(0x82, 64, 70)), { number: 64, channel: 2 });
  assert.equal(noteOnMessage(Uint8Array.of(0xb2, 64, 127)), undefined);
});

test('MIDI bridge monitors input and unplug, sends paired output, and closes ports', async (t) => {
  const { createReferenceMidi } = await import('../src/music/reference-midi.ts');
  const events = [];
  const changes = [];
  const messages = [];
  class Port extends EventTarget {
    state = 'connected';
    constructor(id) { super(); this.id = id; }
    send(bytes) { messages.push(bytes); }
    close() { this.closed = true; return Promise.resolve(); }
  }
  const source = new Port('input');
  const target = new Port('output');
  const access = Object.assign(new EventTarget(), { inputs: new Map([['input', source]]), outputs: new Map([['output', target]]) });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => { if (original) Object.defineProperty(globalThis, 'navigator', original); else delete globalThis.navigator; });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { requestMIDIAccess(options) {
    assert.deepEqual(options, { sysex: false });
    return Promise.resolve(access);
  } } });
  const emit = (port, bytes) => port.dispatchEvent(Object.assign(new Event('midimessage'), { data: Uint8Array.from(bytes) }));
  const midi = createReferenceMidi((ports, inputCount) => changes.push([ports.length, inputCount]), (...note) => events.push(note));
  assert.equal(await midi.connect(), true);
  assert.deepEqual(changes.at(-1), [1, 1]);
  emit(source, [0x90, 64, 80]);
  emit(source, [0x90, 64, 0]);
  emit(source, [0x90, 67, 80]);
  source.state = 'disconnected';
  access.dispatchEvent(new Event('statechange'));
  assert.deepEqual(events, [[64, true, 'input:0'], [64, false, 'input:0'], [67, true, 'input:0'], [67, false, 'input:0']]);
  assert.equal(source.closed, true);
  midi.selectOutput('output');
  midi.send(60, true);
  midi.send(60, false);
  midi.send(64, true);
  midi.disconnect();
  assert.deepEqual(messages, [[0x90, 60, 88], [0x80, 60, 0], [0x90, 64, 88], [0x80, 64, 0]]);
  assert.equal(target.closed, true);
});

test('a disconnected pending MIDI request cannot attach late input listeners', async (t) => {
  const { createReferenceMidi } = await import('../src/music/reference-midi.ts');
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => { if (original) Object.defineProperty(globalThis, 'navigator', original); else delete globalThis.navigator; });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { requestMIDIAccess() { return pending; } } });
  const midi = createReferenceMidi(() => {}, () => {});
  const result = midi.connect();
  midi.disconnect();
  finish({});
  assert.equal(await result, false);
});
