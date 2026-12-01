import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeMelody, melodyAudio, melodyPitch, melodyQuestion } from '../src/music/melody-dictation.ts';
import { formatPitch } from '../src/music/pitch.ts';

test('all short and long examples keep their exact bar length and starting tonic', () => {
  for (const size of ['short', 'long']) for (const mode of ['major', 'minor']) for (let index = 0; index < 8; index++) {
    const question = melodyQuestion(index, mode, size);
    assert.equal(question.events.reduce((sum, item) => sum + item.ticks, 0), size === 'short' ? 16 : 32);
    assert.equal(formatPitch(melodyPitch(question, { degree: 1, register: 0 })), formatPitch(question.tonic));
    assert.equal(gradeMelody(question.events, question.events).correct, true);
  }
});

test('a blank middle event and a wrong duration stay independent of surrounding notes', () => {
  const { events } = melodyQuestion(0, 'major', 'short');
  const answer = events.map((event, i) => i === 1 ? { ...event, degree: undefined } : i === 2 ? { ...event, ticks: 4 } : event);
  const result = gradeMelody(events, answer);
  assert.deepEqual(result.rows.map(({ missing }) => missing), [false, true, false, false]);
  assert.equal(result.pitchCount, 3);
  assert.equal(result.rhythmCount, 2);
  assert.equal(result.correct, false);
});

test('segment replay transposes neither pitches nor tonic and plays the original timing', () => {
  const question = melodyQuestion(0, 'minor', 'short');
  const all = melodyAudio(question, question.events, 120, 'all');
  const second = melodyAudio(question, question.events, 120, 'second');
  assert.deepEqual(all.map(({ delay }) => delay), [0, 500, 750, 1500]);
  assert.deepEqual(second.map(({ pitch, cue }) => [formatPitch(pitch), cue]), all.slice(2).map(({ pitch, cue }) => [formatPitch(pitch), cue]));
  assert.equal(second[0].delay, 0);
  assert.equal(second[1].delay, 750);
  assert.ok(second[0].duration > second[1].duration);
  const answer = question.events.map((event, i) => i === 1 ? { ...event, degree: undefined } : event);
  assert.deepEqual(melodyAudio(question, answer, 120, 'all').map(({ delay }) => delay), [0, 750, 1500]);
});
